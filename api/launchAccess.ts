import type { Subscription, User } from "@db/schema";

export const LAUNCH_DAYS = 30;
const DAY_MS = 24 * 60 * 60 * 1000;

export type AccessState = "launch_free" | "subscription" | "expired";
export type AccessUser = Pick<User, "launchStartedAt" | "launchEndsAt">;
export type AccessSubscription = Pick<Subscription, "status" | "currentPeriodEnd"> | null;

export type LaunchAccess = {
  state: AccessState;
  active: boolean;
  startedAt: Date | null;
  endsAt: Date | null;
  daysRemaining: number;
  subscriptionStatus: string | null;
};

export function createLaunchWindow(now = new Date()) {
  return {
    launchStartedAt: now,
    launchEndsAt: new Date(now.getTime() + LAUNCH_DAYS * DAY_MS),
  };
}

export function resolveLaunchAccess(
  user: AccessUser,
  subscription: AccessSubscription,
  now = new Date(),
): LaunchAccess {
  const subscriptionActive = Boolean(
    subscription
    && ["active", "trialing"].includes(subscription.status)
    && (!subscription.currentPeriodEnd || subscription.currentPeriodEnd > now),
  );

  if (subscriptionActive && subscription) {
    return {
      state: "subscription",
      active: true,
      startedAt: user.launchStartedAt,
      endsAt: subscription.currentPeriodEnd,
      daysRemaining: 0,
      subscriptionStatus: subscription.status,
    };
  }

  const startedAt = user.launchStartedAt;
  const endsAt = user.launchEndsAt;
  const launchActive = Boolean(startedAt && endsAt && startedAt <= now && now < endsAt);
  const daysRemaining = launchActive && endsAt
    ? Math.max(0, Math.ceil((endsAt.getTime() - now.getTime()) / DAY_MS))
    : 0;

  return {
    state: launchActive ? "launch_free" : "expired",
    active: launchActive,
    startedAt,
    endsAt,
    daysRemaining,
    subscriptionStatus: subscription?.status ?? null,
  };
}
