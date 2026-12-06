import Stripe from "stripe";

export const PLAN_PRICES = {
  carrier: { USD: 3900, CAD: 5500 },
  broker: { USD: 9900, CAD: 13900 },
} as const;

export type BillingPlan = keyof typeof PLAN_PRICES;
export type BillingCurrency = keyof typeof PLAN_PRICES.carrier;

export function getStripe() {
  const secretKey = process.env.STRIPE_SECRET_KEY;
  if (!secretKey) return null;
  return new Stripe(secretKey);
}

export function billingMode() {
  const key = process.env.STRIPE_SECRET_KEY;
  if (!key) return "unconfigured" as const;
  if (key.startsWith("sk_live_") || key.startsWith("rk_live_")) return "live" as const;
  if (key.startsWith("sk_test_") || key.startsWith("rk_test_")) return "test" as const;
  return "unconfigured" as const;
}
