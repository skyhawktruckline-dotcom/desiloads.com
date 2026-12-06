import { eq } from "drizzle-orm";
import { TRPCError } from "@trpc/server";
import { z } from "zod";
import { createRouter, publicQuery } from "./middleware";
import { getDb } from "./queries/connection";
import { subscriptions, users } from "@db/schema";
import { requireUser } from "./session";
import { billingMode, getStripe, PLAN_PRICES } from "./stripe";
import { getUserAccess } from "./launch";
import { LAUNCH_DAYS } from "./launchAccess";

const checkoutInput = z.object({ plan: z.enum(["carrier", "broker"]), currency: z.enum(["USD", "CAD"]) });

export const billingRouter = createRouter({
  config: publicQuery.query(() => ({
    configured: Boolean(process.env.STRIPE_SECRET_KEY),
    mode: billingMode(),
    prices: PLAN_PRICES,
    launchDays: LAUNCH_DAYS,
  })),

  access: publicQuery.query(async ({ ctx }) => {
    const user = await requireUser(ctx);
    return getUserAccess(user);
  }),

  mySubscription: publicQuery.query(async ({ ctx }) => {
    const user = await requireUser(ctx);
    return (await getDb().query.subscriptions.findFirst({ where: eq(subscriptions.userId, user.id) })) ?? null;
  }),

  createCheckout: publicQuery.input(checkoutInput).mutation(async ({ ctx, input }) => {
    const user = await requireUser(ctx);
    const stripe = getStripe();
    if (!stripe) throw new TRPCError({ code: "PRECONDITION_FAILED", message: "Online checkout is not configured yet. You can still use the demonstration board." });
    const origin = new URL(ctx.req.url).origin;
    const session = await stripe.checkout.sessions.create({
      mode: "subscription",
      customer: user.stripeCustomerId ?? undefined,
      customer_email: user.stripeCustomerId ? undefined : user.email,
      client_reference_id: String(user.id),
      line_items: [{
        quantity: 1,
        price_data: {
          currency: input.currency.toLowerCase(),
          unit_amount: PLAN_PRICES[input.plan][input.currency],
          recurring: { interval: "month" },
          product_data: {
            name: `DesiLoads ${input.plan === "carrier" ? "Carrier" : "Broker"} membership`,
            tax_code: "txcd_10103000",
          },
        },
      }],
      metadata: { userId: String(user.id), plan: input.plan },
      subscription_data: { metadata: { userId: String(user.id), plan: input.plan } },
      success_url: `${origin}/pricing?checkout=success`,
      cancel_url: `${origin}/pricing?checkout=cancelled`,
      allow_promotion_codes: true,
    });
    return { url: session.url };
  }),

  createPortal: publicQuery.mutation(async ({ ctx }) => {
    const user = await requireUser(ctx);
    const stripe = getStripe();
    if (!stripe) throw new TRPCError({ code: "PRECONDITION_FAILED", message: "Billing is not configured yet." });
    if (!user.stripeCustomerId) throw new TRPCError({ code: "NOT_FOUND", message: "No Stripe customer is linked to this account yet." });
    const session = await stripe.billingPortal.sessions.create({
      customer: user.stripeCustomerId,
      return_url: `${new URL(ctx.req.url).origin}/activity`,
    });
    return { url: session.url };
  }),
});

export async function linkCustomer(userId: number, customerId: string) {
  await getDb().update(users).set({ stripeCustomerId: customerId }).where(eq(users.id, userId));
}

export { subscriptions };
