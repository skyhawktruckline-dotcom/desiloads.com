import { createRouter, publicQuery } from "./middleware";
import { authRouter } from "./authRouter";
import { loadsRouter } from "./loadsRouter";
import { billingRouter } from "./billingRouter";
import { notificationsRouter } from "./notificationsRouter";

export const appRouter = createRouter({
  ping: publicQuery.query(() => ({ ok: true, ts: Date.now() })),
  auth: authRouter,
  loads: loadsRouter,
  billing: billingRouter,
  notifications: notificationsRouter,
});

export type AppRouter = typeof appRouter;
