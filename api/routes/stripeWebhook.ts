import { bodyLimit } from "hono/body-limit";
import { Hono } from "hono";
import type Stripe from "stripe";
import { getStripe, syncStripeSubscription } from "../billing";

function subscriptionId(value: string | Stripe.Subscription | null) {
  return typeof value === "string" ? value : value?.id ?? null;
}

export const stripeWebhookRoutes = new Hono();

stripeWebhookRoutes.post(
  "/",
  bodyLimit({ maxSize: 1024 * 1024, onError: (c) => c.body(null, 413) }),
  async (c) => {
    const webhookSecret = process.env.STRIPE_WEBHOOK_SECRET?.trim();
    const signature = c.req.header("stripe-signature");
    if (!webhookSecret) return c.json({ error: "Stripe webhook is not configured" }, 503);
    if (!signature) return c.json({ error: "Missing Stripe signature" }, 400);

    const payload = await c.req.text();
    let event: Stripe.Event;
    try {
      event = await getStripe().webhooks.constructEvent(payload, signature, webhookSecret);
    } catch {
      return c.json({ error: "Invalid Stripe signature" }, 400);
    }

    if (event.type === "checkout.session.completed") {
      const session = event.data.object;
      const id = subscriptionId(session.subscription);
      if (session.mode === "subscription" && id) {
        const subscription = await getStripe().subscriptions.retrieve(id);
        await syncStripeSubscription(subscription);
      }
    } else if (
      event.type === "customer.subscription.created"
      || event.type === "customer.subscription.updated"
      || event.type === "customer.subscription.deleted"
    ) {
      await syncStripeSubscription(event.data.object);
    }

    return c.json({ received: true });
  },
);
