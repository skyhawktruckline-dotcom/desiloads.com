import { eq } from "drizzle-orm";
import { TRPCError } from "@trpc/server";
import { z } from "zod";
import { createRouter, publicQuery } from "./middleware";
import { getDb } from "./queries/connection";
import { notificationPreferences, users } from "@db/schema";
import { hashPassword, verifyPassword } from "./password";
import { endSession, getSessionUser, startSession } from "./session";
import { createLaunchWindow } from "./launchAccess";

const email = z.string().trim().email().max(320).transform((value) => value.toLowerCase());
const credentials = z.object({
  email,
  password: z.string().min(1).max(128),
});

export const authRouter = createRouter({
  me: publicQuery.query(({ ctx }) => getSessionUser(ctx)),

  register: publicQuery.input(z.object({
    email,
    password: z.string().min(12).max(128),
    name: z.string().trim().min(2).max(160),
    company: z.string().trim().max(180).optional(),
    role: z.enum(["carrier", "broker"]).default("carrier"),
  })).mutation(async ({ ctx, input }) => {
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
  }),

  login: publicQuery.input(credentials).mutation(async ({ ctx, input }) => {
    const user = await getDb().query.users.findFirst({ where: eq(users.email, input.email) });
    if (!user || !verifyPassword(input.password, user.passwordHash)) {
      throw new TRPCError({ code: "UNAUTHORIZED", message: "Email or password is incorrect." });
    }
    await startSession(ctx, user.id);
    const { passwordHash: _passwordHash, ...safeUser } = user;
    void _passwordHash;
    return safeUser;
  }),

  logout: publicQuery.mutation(async ({ ctx }) => {
    await endSession(ctx);
    return { ok: true };
  }),
});
