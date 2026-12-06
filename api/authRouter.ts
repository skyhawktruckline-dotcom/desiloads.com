import { and, eq, gt, isNull } from "drizzle-orm";
import { TRPCError } from "@trpc/server";
import { z } from "zod";
import { createRouter, publicQuery } from "./middleware";
import { getDb } from "./queries/connection";
import { notificationPreferences, passwordResetTokens, sessions, users } from "@db/schema";
import { createSessionToken, hashPassword, verifyPassword } from "./password";
import { endSession, getSessionUser, startSession } from "./session";
import { createLaunchWindow } from "./launchAccess";
import { emailProviderConfigured, sendEmailMessage } from "./notificationProviders";
import {
  buildPasswordResetUrl,
  hashPasswordResetToken,
  PASSWORD_RESET_TTL_MS,
  passwordResetEmailText,
} from "./passwordReset";
import { enforceAuthRateLimit } from "./lib/authRateLimit";
import { log } from "./lib/logger";

const email = z.string().trim().email().max(320).transform((value) => value.toLowerCase());
const credentials = z.object({
  email,
  password: z.string().min(1).max(128),
});

export const AUTH_UNAVAILABLE_MESSAGE = "We couldn’t process your request right now. Please try again shortly.";

function safeAuthOperation<Args extends unknown[], Result>(operation: (...args: Args) => Promise<Result>) {
  return async (...args: Args): Promise<Result> => {
    try {
      return await operation(...args);
    } catch (error) {
      if (error instanceof TRPCError) throw error;
      const cause = typeof error === "object" && error !== null && "cause" in error ? error.cause : undefined;
      const databaseCode = typeof cause === "object" && cause !== null && "code" in cause
        ? String(cause.code)
        : undefined;
      // Never log query text, parameters, email addresses, password hashes, or tokens.
      log.error("Authentication operation failed", { databaseCode });
      throw new TRPCError({ code: "INTERNAL_SERVER_ERROR", message: AUTH_UNAVAILABLE_MESSAGE });
    }
  };
}

export const authRouter = createRouter({
  me: publicQuery.query(({ ctx }) => getSessionUser(ctx)),

  register: publicQuery.input(z.object({
    email,
    password: z.string().min(12).max(128),
    name: z.string().trim().min(2).max(160),
    company: z.string().trim().max(180).optional(),
    role: z.enum(["carrier", "broker"]).default("carrier"),
  })).mutation(safeAuthOperation(async ({ ctx, input }) => {
    const db = getDb();
    const existing = await db.select({ id: users.id }).from(users).where(eq(users.email, input.email)).limit(1);
    if (existing.length) throw new TRPCError({ code: "CONFLICT", message: "An account already uses this email." });
    const id = await db.transaction(async (tx) => {
      const [{ id: userId }] = await tx.insert(users).values({
        email: input.email,
        passwordHash: hashPassword(input.password),
        name: input.name,
        company: input.company || null,
        role: input.role,
        ...createLaunchWindow(),
      }).$returningId();
      await tx.insert(notificationPreferences).values({ userId });
      return userId;
    });
    await startSession(ctx, id);
    const user = await db.query.users.findFirst({ where: eq(users.id, id) });
    if (!user) throw new TRPCError({ code: "INTERNAL_SERVER_ERROR" });
    const { passwordHash: _passwordHash, ...safeUser } = user;
    void _passwordHash;
    return safeUser;
  })),

  login: publicQuery.input(credentials).mutation(safeAuthOperation(async ({ ctx, input }) => {
    const user = await getDb().query.users.findFirst({ where: eq(users.email, input.email) });
    if (!user || !verifyPassword(input.password, user.passwordHash)) {
      throw new TRPCError({ code: "UNAUTHORIZED", message: "Email or password is incorrect." });
    }
    await startSession(ctx, user.id);
    const { passwordHash: _passwordHash, ...safeUser } = user;
    void _passwordHash;
    return safeUser;
  })),

  requestPasswordReset: publicQuery.input(z.object({ email })).mutation(safeAuthOperation(async ({ ctx, input }) => {
    enforceAuthRateLimit({
      headers: ctx.req.headers,
      scope: "login",
      identifier: `forgot-password:${input.email}`,
      limit: 5,
      windowMs: 15 * 60 * 1000,
    });

    const db = getDb();
    const user = await db.query.users.findFirst({ where: eq(users.email, input.email) });
    if (user && emailProviderConfigured()) {
      const token = createSessionToken();
      const now = new Date();
      const resetUrl = buildPasswordResetUrl(ctx.req.url, token);
      await db.transaction(async (tx) => {
        await tx.update(passwordResetTokens)
          .set({ usedAt: now })
          .where(and(eq(passwordResetTokens.userId, user.id), isNull(passwordResetTokens.usedAt)));
        await tx.insert(passwordResetTokens).values({
          userId: user.id,
          tokenHash: hashPasswordResetToken(token),
          expiresAt: new Date(now.getTime() + PASSWORD_RESET_TTL_MS),
        });
      });

      try {
        await sendEmailMessage({
          to: user.email,
          subject: "Reset your DesiLoads password",
          text: passwordResetEmailText(user.name, resetUrl),
        });
      } catch {
        log.warn("Password reset email was not accepted by the provider", { userId: user.id });
      }
    } else if (user) {
      log.warn("Password reset requested while email delivery is not configured", { userId: user.id });
    }

    return { ok: true };
  })),

  resetPassword: publicQuery.input(z.object({
    token: z.string().regex(/^[A-Za-z0-9_-]{43}$/),
    password: z.string().min(12).max(128),
  })).mutation(safeAuthOperation(async ({ ctx, input }) => {
    const tokenHash = hashPasswordResetToken(input.token);
    enforceAuthRateLimit({
      headers: ctx.req.headers,
      scope: "login",
      identifier: `reset-password:${tokenHash.slice(0, 16)}`,
      limit: 10,
      windowMs: 15 * 60 * 1000,
    });

    const invalidReset = () => new TRPCError({
      code: "BAD_REQUEST",
      message: "This reset link is invalid or has expired. Please request a new one.",
    });
    const db = getDb();
    const now = new Date();
    const [resetToken] = await db.select({
      id: passwordResetTokens.id,
      userId: passwordResetTokens.userId,
    }).from(passwordResetTokens).where(and(
      eq(passwordResetTokens.tokenHash, tokenHash),
      isNull(passwordResetTokens.usedAt),
      gt(passwordResetTokens.expiresAt, now),
    )).limit(1);
    if (!resetToken) throw invalidReset();

    const nextPasswordHash = hashPassword(input.password);
    await db.transaction(async (tx) => {
      const [claimed] = await tx.update(passwordResetTokens)
        .set({ usedAt: now })
        .where(and(
          eq(passwordResetTokens.id, resetToken.id),
          isNull(passwordResetTokens.usedAt),
          gt(passwordResetTokens.expiresAt, now),
        ));
      if (claimed.affectedRows !== 1) throw invalidReset();

      await tx.update(users).set({ passwordHash: nextPasswordHash }).where(eq(users.id, resetToken.userId));
      await tx.delete(sessions).where(eq(sessions.userId, resetToken.userId));
      await tx.update(passwordResetTokens)
        .set({ usedAt: now })
        .where(and(eq(passwordResetTokens.userId, resetToken.userId), isNull(passwordResetTokens.usedAt)));
    });

    return { ok: true };
  })),

  logout: publicQuery.mutation(async ({ ctx }) => {
    await endSession(ctx);
    return { ok: true };
  }),
});
