import { authRouter } from "./auth-router";
import { billingRouter } from "./billingRouter";
import { loadRouter } from "./loadRouter";
import { signupRouter } from "./signupRouter";
import { createRouter, publicQuery } from "./middleware";

export const appRouter = createRouter({
  ping: publicQuery.query(() => ({ ok: true, ts: Date.now() })),
  auth: authRouter,
  billing: billingRouter,
  loads: loadRouter,
  signups: signupRouter,
});

export type AppRouter = typeof appRouter;
