import { describe, expect, it } from "vitest";
import { createLaunchWindow, LAUNCH_DAYS, resolveLaunchAccess } from "./launchAccess";

const now = new Date("2026-12-06T12:00:00.000Z");
const window = createLaunchWindow(now);

describe("30-day launch access", () => {
  it("creates an exact 30-day window", () => {
    expect(LAUNCH_DAYS).toBe(30);
    expect(window.launchStartedAt).toEqual(now);
    expect(window.launchEndsAt.toISOString()).toBe("2027-01-05T12:00:00.000Z");
  });

  it("allows actions during the launch window and reports rounded-up days", () => {
    const access = resolveLaunchAccess(window, null, new Date("2027-01-04T13:00:00.000Z"));
    expect(access).toMatchObject({ state: "launch_free", active: true, daysRemaining: 1 });
  });

  it("expires at the end instant without billing", () => {
    const access = resolveLaunchAccess(window, null, window.launchEndsAt);
    expect(access).toMatchObject({ state: "expired", active: false, daysRemaining: 0 });
  });

  it.each(["active", "trialing"])("lets %s subscriptions override launch expiry", (status) => {
    const access = resolveLaunchAccess(window, {
      status,
      currentPeriodEnd: new Date("2027-02-01T12:00:00.000Z"),
    }, new Date("2027-01-20T12:00:00.000Z"));
    expect(access).toMatchObject({ state: "subscription", active: true });
  });

  it("does not treat an expired or cancelled subscription as active", () => {
    const expired = resolveLaunchAccess(window, {
      status: "active",
      currentPeriodEnd: new Date("2026-12-01T12:00:00.000Z"),
    }, now);
    expect(expired.state).toBe("launch_free");
    const cancelled = resolveLaunchAccess(window, { status: "canceled", currentPeriodEnd: null }, window.launchEndsAt);
    expect(cancelled.state).toBe("expired");
  });

  it("fails closed for legacy records that have no launch dates", () => {
    expect(resolveLaunchAccess({ launchStartedAt: null, launchEndsAt: null }, null, now).active).toBe(false);
  });
});
