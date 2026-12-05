import { TRPCError } from "@trpc/server";
import { z } from "zod";
import { createRouter, publicQuery } from "./middleware";
import { destroySession, hashPassword, issueSession, verifyPassword } from "./localAuth";
import { clearAuthRateLimit, enforceAuthRateLimit } from "./lib/authRateLimit";
import {
  createLocalAccount,
  findLocalAccountByEmail,
  findUserById,
  markUserSignedIn,
  normalizeEmail,
} from "./queries/users";

const emailField = z.string().trim().email().max(320).transform(normalizeEmail);

function isDuplicateEntry(error: unknown): boolean {
  return typeof error === "object" && error !== null && "code" in error && error.code === "ER_DUP_ENTRY";
}

export const authRouter = createRouter({
  me: publicQuery.query((opts) => opts.ctx.user ?? null),

  register: publicQuery
    .input(z.object({
      name: z.string().trim().min(2).max(120),
      email: emailField,
      password: z.string().min(12).max(128),
    }))
    .mutation(async ({ ctx, input }) => {
      enforceAuthRateLimit({
        headers: ctx.req.headers,
        scope: "register",
        identifier: input.email,
        limit: 5,
        windowMs: 60 * 60 * 1000,
      });
      const existing = await findLocalAccountByEmail(input.email);
      if (existing) {
        throw new TRPCError({ code: "CONFLICT", message: "An account already exists for this email." });
      }

      try {
        const userId = await createLocalAccount({
          name: input.name,
          email: input.email,
          passwordHash: await hashPassword(input.password),
        });
        await issueSession(userId, ctx.req.headers, ctx.resHeaders);
        return { success: true };
      } catch (error) {
        if (isDuplicateEntry(error)) {
          throw new TRPCError({ code: "CONFLICT", message: "An account already exists for this email." });
        }
        throw error;
      }
    }),

  login: publicQuery
    .input(z.object({
      email: emailField,
      password: z.string().min(1).max(128),
    }))
    .mutation(async ({ ctx, input }) => {
      enforceAuthRateLimit({
        headers: ctx.req.headers,
        scope: "login",
        identifier: input.email,
        limit: 10,
        windowMs: 15 * 60 * 1000,
      });
      const account = await findLocalAccountByEmail(input.email);
      const user = account ? await findUserById(account.userId) : undefined;
      const valid = account && await verifyPassword(input.password, account.passwordHash);

      if (!account || !user || !valid) {
        throw new TRPCError({ code: "UNAUTHORIZED", message: "Email or password is incorrect." });
      }

      await markUserSignedIn(user.id);
      clearAuthRateLimit(ctx.req.headers, "login", input.email);
      await issueSession(user.id, ctx.req.headers, ctx.resHeaders);
      return { success: true };
    }),

  logout: publicQuery.mutation(async ({ ctx }) => {
    await destroySession(ctx.req.headers, ctx.resHeaders);
    return { success: true };
  }),
});
