import { eq } from "drizzle-orm";
import { subscriptions, type InsertSubscription } from "@db/schema";
import { getDb } from "./connection";

export async function findSubscriptionByUserId(userId: number) {
  const [row] = await getDb().select().from(subscriptions).where(eq(subscriptions.userId, userId)).limit(1);
  return row ?? null;
}

export async function findSubscriptionByStripeId(stripeSubscriptionId: string) {
  const [row] = await getDb().select().from(subscriptions)
    .where(eq(subscriptions.stripeSubscriptionId, stripeSubscriptionId)).limit(1);
  return row ?? null;
}

export async function upsertSubscription(values: InsertSubscription) {
  await getDb().insert(subscriptions).values(values).onDuplicateKeyUpdate({
    set: {
      userId: values.userId,
      plan: values.plan,
      currency: values.currency,
      status: values.status,
      stripeCustomerId: values.stripeCustomerId,
      stripeSubscriptionId: values.stripeSubscriptionId,
    },
  });
  if (typeof values.userId !== "number") throw new Error("A numeric user ID is required");
  return findSubscriptionByUserId(values.userId);
}
