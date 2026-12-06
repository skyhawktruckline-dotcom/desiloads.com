import Stripe from "stripe";
import { billingPlans, type BillingCurrency, type BillingPlan } from "@contracts/billing";
import { findSubscriptionByStripeId, upsertSubscription } from "./queries/billing";

let cachedClient: Stripe | null = null;
let cachedKey = "";

export function stripeConfiguration() {
  const key = process.env.STRIPE_SECRET_KEY?.trim() ?? "";
  const webhookSecret = process.env.STRIPE_WEBHOOK_SECRET?.trim() ?? "";
  return {
    configured: Boolean(key && webhookSecret),
   mode: key.startsWith("sk_live_") || key.startsWith("rk_live_") ? "live" as const : key.startsWith("sk_test_") || key.startsWith("rk_test_") ? "test" as const : "unconfigured" as const,
  };
}

export function getStripe() {
  const key = process.env.STRIPE_SECRET_KEY?.trim();
  if (!key) throw new Error("Stripe secret key is not configured");
  if (!cachedClient || cachedKey !== key) {
    cachedClient = new Stripe(key);
    cachedKey = key;
  }
  return cachedClient;
}

export function requestOrigin(req: Request) {
  return new URL(req.url).origin;
}

function objectId(value: string | { id: string } | null) {
  return typeof value === "string" ? value : value?.id ?? null;
}

export async function syncStripeSubscription(subscription: Stripe.Subscription) {
  const existing = await findSubscriptionByStripeId(subscription.id);
  const metadataUserId = Number(subscription.metadata?.userId);
  const userId = Number.isSafeInteger(metadataUserId) && metadataUserId > 0 ? metadataUserId : existing?.userId;
  const metadataPlan = subscription.metadata?.plan;
  const plan: BillingPlan | undefined = metadataPlan === "carrier" || metadataPlan === "broker"
    ? metadataPlan
    : existing?.plan;
  const stripeCurrency = subscription.currency?.toUpperCase();
  const currency: BillingCurrency | undefined = stripeCurrency === "USD" || stripeCurrency === "CAD"
    ? stripeCurrency
    : existing?.currency;
  const stripeCustomerId = objectId(subscription.customer);

  if (!userId || !plan || !currency || !stripeCustomerId || !(plan in billingPlans)) return false;

  await upsertSubscription({
    userId,
    plan,
    currency,
    status: subscription.status,
    stripeCustomerId,
    stripeSubscriptionId: subscription.id,
  });
  return true;
}
