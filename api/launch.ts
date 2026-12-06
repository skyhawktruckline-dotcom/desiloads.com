import { eq } from "drizzle-orm";
import { TRPCError } from "@trpc/server";
import { subscriptions } from "@db/schema";
import { getDb } from "./queries/connection";
import { requireUser } from "./session";
import { resolveLaunchAccess } from "./launchAccess";
import type { TrpcContext } from "./context";

export async function getUserAccess(user: Parameters<typeof resolveLaunchAccess>[0] & { id: number }) {
  const subscription = await getDb().query.subscriptions.findFirst({
    where: eq(subscriptions.userId, user.id),
  });
  return resolveLaunchAccess(user, subscription ?? null);
}

export async function requireActiveAccess(ctx: TrpcContext) {
  const user = await requireUser(ctx);
  const access = await getUserAccess(user);
  if (!access.active) {
    throw new TRPCError({
      code: "FORBIDDEN",
      message: "Your 30-day free access has ended. Choose a membership to post, book, or save alert lanes. Browsing remains free.",
    });
  }
  return { user, access };
}
