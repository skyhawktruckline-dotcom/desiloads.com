import { TRPCError } from "@trpc/server";
import { z } from "zod";
import { billingPlans } from "@contracts/billing";
import { getStripe, requestOrigin, stripeConfiguration } from "./billing";
import { createRouter, authedQuery, publicQuery } from "./middleware";
import { findSubscriptionByUserId } from "./queries/billing";

const checkoutInput = z.object({
  plan: z.enum(["carrier", "broker"]),
  currency: z.enum(["USD", "CAD"]),
});

export const billingRouter = createRouter({
  config: publicQuery.query(() => stripeConfiguration()),

  mySubscription: authedQuery.query(async ({ ctx }) => {
    const subscription = await findSubscriptionByUserId(ctx.user.id);
    if (!subscription) return null;
    return {
      plan: subscription.plan,
      currency: subscription.currency,
      status: subscription.status,
    };
  }),

  createCheckout: authedQuery.input(checkoutInput).mutation(async ({ ctx, input }) => {
    if (!stripeConfiguration().configured) {
      throw new TRPCError({ code: "PRECONDITION_FAILED", message: "Stripe checkout is not configured yet." });
    }

    const origin = requestOrigin(ctx.req);
    const plan = billingPlans[input.plan];
    const metadata = { userId: String(ctx.user.id), plan: input.plan, currency: input.currency };

    try {
      const session = await getStripe().checkout.sessions.create({
        mode: "subscription",
        line_items: [{
          quantity: 1,
          price_data: {
            currency: input.currency.toLowerCase(),
            unit_amount: plan.amounts[input.currency],
            recurring: { interval: "month" },
            product_data: { name: plan.label, tax_code: "txcd_10103000" },
          },
        }],
        customer_email: ctx.user.email ?? undefined,
        client_reference_id: String(ctx.user.id),
        metadata,
        subscription_data: { metadata },
        success_url: `${origin}/pricing?checkout=success`,
        cancel_url: `${origin}/pricing?checkout=cancelled`,
      });
      if (!session.url) throw new Error("Stripe did not return a checkout URL");
      return { url: session.url };
    } catch (error) {
      throw new TRPCError({
        code: "INTERNAL_SERVER_ERROR",
        message: "Could not start secure checkout. Please try again.",
        cause: error,
      });
    }
  }),

  createPortal: authedQuery.mutation(async ({ ctx }) => {
    const subscription = await findSubscriptionByUserId(ctx.user.id);
    if (!subscription) {
      throw new TRPCError({ code: "NOT_FOUND", message: "No Stripe subscription is linked to this account." });
    }

    try {
      const session = await getStripe().billingPortal.sessions.create({
        customer: subscription.stripeCustomerId,
        return_url: `${requestOrigin(ctx.req)}/activity`,
      });
      return { url: session.url };
    } catch (error) {
      throw new TRPCError({
        code: "INTERNAL_SERVER_ERROR",
        message: "Could not open billing management. Please try again.",
        cause: error,
      });
    }
  }),
});
