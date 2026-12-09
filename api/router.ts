import { createRouter, publicQuery } from "./middleware";
import { authRouter } from "./authRouter";
import { loadsRouter } from "./loadsRouter";
import { billingRouter } from "./billingRouter";
import { notificationsRouter } from "./notificationsRouter";
import { trustRouter } from "./trustRouter";

export const appRouter = createRouter({
  ping: publicQuery.query(() => ({ ok: true, ts: Date.now() })),
  auth: authRouter,
  loads: loadsRouter,
  billing: billingRouter,
  notifications: notificationsRouter,
  trust: trustRouter,
});

export type AppRouter = typeof appRouter;
