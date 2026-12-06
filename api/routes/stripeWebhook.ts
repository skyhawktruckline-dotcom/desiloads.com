import type { Context } from "hono";
import { eq } from "drizzle-orm";
import type Stripe from "stripe";
import { getDb } from "../queries/connection";
import { subscriptions } from "@db/schema";
import { getStripe } from "../stripe";
import { linkCustomer } from "../billingRouter";
import { log } from "../lib/logger";

async function saveSubscription(subscription: Stripe.Subscription, fallback?: { userId?: string; plan?: string }) {
  const db = getDb();
  const existing = await db.query.subscriptions.findFirst({ where: eq(subscriptions.stripeSubscriptionId, subscription.id) });
  const userId = Number(subscription.metadata.userId || fallback?.userId || existing?.userId || 0);
  if (!Number.isInteger(userId) || userId <= 0) return;
  const rawPlan = subscription.metadata.plan || fallback?.plan || existing?.plan || "carrier";
  const plan: "carrier" | "broker" = rawPlan === "broker" ? "broker" : "carrier";
  const customerId = typeof subscription.customer === "string" ? subscription.customer : subscription.customer.id;
  const periodEnd = subscription.items.data[0]?.current_period_end;
  const currency = subscription.items.data[0]?.price.currency.toUpperCase() === "CAD" ? "CAD" as const : "USD" as const;
  const values = {
    userId,
    stripeCustomerId: customerId,
    stripeSubscriptionId: subscription.id,
    plan,
    currency,
    status: subscription.status,
    currentPeriodEnd: periodEnd ? new Date(periodEnd * 1000) : null,
  };
  await db.insert(subscriptions).values(values).onDuplicateKeyUpdate({
    set: {
      userId: values.userId,
      stripeCustomerId: values.stripeCustomerId,
      plan: values.plan,
      currency: values.currency,
      status: values.status,
      currentPeriodEnd: values.currentPeriodEnd,
    },
  });
  await linkCustomer(userId, customerId);
}

export async function stripeWebhookHandler(c: Context) {
  const stripe = getStripe();
  const webhookSecret = process.env.STRIPE_WEBHOOK_SECRET;
  if (!stripe || !webhookSecret) return c.json({ error: "Stripe webhook is not configured." }, 503);
  const signature = c.req.header("stripe-signature");
  if (!signature) return c.json({ error: "Missing Stripe signature." }, 400);
  let event: Stripe.Event;
  try {
    const rawBody = await c.req.text();
    event = stripe.webhooks.constructEvent(rawBody, signature, webhookSecret);
  } catch (error) {
    log.warn("Stripe webhook signature rejected", { error: error instanceof Error ? error.message : String(error) });
    return c.json({ error: "Invalid Stripe signature." }, 400);
  }

  try {
    if (event.type === "checkout.session.completed") {
      const session = event.data.object;
      if (session.mode === "subscription" && session.subscription) {
        const subscriptionId = typeof session.subscription === "string" ? session.subscription : session.subscription.id;
        const subscription = await stripe.subscriptions.retrieve(subscriptionId);
        await saveSubscription(subscription, { userId: session.metadata?.userId, plan: session.metadata?.plan });
      }
    }
    if (["customer.subscription.created", "customer.subscription.updated", "customer.subscription.deleted"].includes(event.type)) {
      await saveSubscription(event.data.object as Stripe.Subscription);
    }
    return c.json({ received: true });
  } catch (error) {
    log.error("Stripe webhook processing failed", { error: error instanceof Error ? error.message : String(error) });
    return c.json({ error: "Webhook processing failed." }, 500);
  }
}
