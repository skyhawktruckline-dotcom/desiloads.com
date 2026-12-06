import { and, asc, eq, lt, ne, or } from "drizzle-orm";
import {
  loads,
  notificationDeliveries,
  notificationPreferences,
  notifications,
  savedSearches,
  subscriptions,
  users,
  type Load,
  type NotificationDelivery,
  type NotificationPreferences,
  type User,
} from "@db/schema";
import { getDb } from "./queries/connection";
import { resolveLaunchAccess } from "./launchAccess";
import { loadMatchesSavedSearch } from "./loadMatching";
import {
  emailProviderConfigured,
  notificationProviderStatus,
  safeProviderError,
  sendEmailMessage,
  sendSmsMessage,
  smsProviderConfigured,
} from "./notificationProviders";
import { maskPhone } from "./phoneVerification";
import { log } from "./lib/logger";

function maskEmail(email: string) {
  const [local, domain] = email.split("@");
  return `${local?.slice(0, 1) || "•"}•••@${domain || "email"}`;
}

function money(load: Load) {
  return new Intl.NumberFormat("en-US", { style: "currency", currency: load.currency }).format(load.rateCents / 100);
}

function appBaseUrl() {
  return (process.env.PUBLIC_APP_URL || "https://desiloads.com").replace(/\/$/, "");
}

function preferencesFor(value: NotificationPreferences | null) {
  return value ?? {
    emailEnabled: true,
    smsEnabled: false,
  };
}

export async function processLoadMatches(loadId: number) {
  const db = getDb();
  const load = await db.query.loads.findFirst({ where: eq(loads.id, loadId) });
  if (!load || load.isSample || load.status !== "open") return { matched: 0 };

  const conditions = [eq(savedSearches.alertsEnabled, true), eq(users.role, "carrier")];
  if (load.postedByUserId !== null) conditions.push(ne(savedSearches.userId, load.postedByUserId));
  const candidates = await db.select({
    search: savedSearches,
    recipient: users,
    preferences: notificationPreferences,
    subscription: subscriptions,
  }).from(savedSearches)
    .innerJoin(users, eq(savedSearches.userId, users.id))
    .leftJoin(notificationPreferences, eq(notificationPreferences.userId, users.id))
    .leftJoin(subscriptions, eq(subscriptions.userId, users.id))
    .where(and(...conditions));

  let matched = 0;
  for (const candidate of candidates) {
    if (!loadMatchesSavedSearch(candidate.search, load)) continue;
    if (!resolveLaunchAccess(candidate.recipient, candidate.subscription).active) continue;

    const existing = await db.query.notifications.findFirst({
      where: and(
        eq(notifications.userId, candidate.recipient.id),
        eq(notifications.savedSearchId, candidate.search.id),
        eq(notifications.loadId, load.id),
      ),
    });
    if (existing) continue;

    const title = `New ${load.equipment} load: ${load.originCity} → ${load.destinationCity}`.slice(0, 200);
    const body = `${load.reference} · ${money(load)} · ${load.distanceMiles} loaded mi · ${load.deadheadMiles} mi deadhead.`;
    let notificationId: number;
    try {
      const [{ id }] = await db.insert(notifications).values({
        userId: candidate.recipient.id,
        savedSearchId: candidate.search.id,
        loadId: load.id,
        title,
        body,
      }).$returningId();
      notificationId = id;
    } catch (error) {
      if ((error as { code?: string }).code === "ER_DUP_ENTRY") continue;
      throw error;
    }

    const preferences = preferencesFor(candidate.preferences);
    const deliveries = [];
    if (preferences.emailEnabled) {
      deliveries.push({
        notificationId,
        channel: "email" as const,
        destinationMask: maskEmail(candidate.recipient.email),
      });
    }
    if (preferences.smsEnabled && candidate.recipient.phone && candidate.recipient.phoneVerifiedAt) {
      deliveries.push({
        notificationId,
        channel: "sms" as const,
        destinationMask: maskPhone(candidate.recipient.phone),
      });
    }
    if (deliveries.length) await db.insert(notificationDeliveries).values(deliveries);
    matched += 1;
  }

  if (matched) await dispatchPendingDeliveries();
  return { matched };
}

type DeliveryWork = {
  delivery: NotificationDelivery;
  notification: typeof notifications.$inferSelect;
  recipient: User;
};

async function deliver(work: DeliveryWork) {
  const { delivery, notification, recipient } = work;
  const db = getDb();
  const providerMissing = delivery.channel === "email"
    ? !emailProviderConfigured()
    : !smsProviderConfigured();
  if (providerMissing) {
    await db.update(notificationDeliveries).set({
      status: "skipped",
      errorMessage: `${delivery.channel === "email" ? "Email" : "SMS"} delivery is not configured on this deployment. The in-site alert remains available.`,
    }).where(eq(notificationDeliveries.id, delivery.id));
    return;
  }

  const attempts = delivery.attempts + 1;
  await db.update(notificationDeliveries).set({
    attempts,
    status: "queued",
    errorMessage: null,
  }).where(eq(notificationDeliveries.id, delivery.id));

  try {
    const result = delivery.channel === "email"
      ? await sendEmailMessage({
        to: recipient.email,
        subject: notification.title,
        text: `${notification.body}\n\nView the load: ${appBaseUrl()}/board?load=${notification.loadId}`,
      })
      : recipient.phone && recipient.phoneVerifiedAt
        ? await sendSmsMessage({
          to: recipient.phone,
          body: `DesiLoads: ${notification.title}. ${notification.body} Reply STOP to opt out.`,
        })
        : { provider: null, providerMessageId: null };

    if (!result.provider) {
      await db.update(notificationDeliveries).set({
        status: "skipped",
        errorMessage: "The phone number is no longer verified.",
      }).where(eq(notificationDeliveries.id, delivery.id));
      return;
    }
    await db.update(notificationDeliveries).set({
      status: "sent",
      provider: result.provider,
      providerMessageId: result.providerMessageId,
      sentAt: new Date(),
      errorMessage: null,
    }).where(eq(notificationDeliveries.id, delivery.id));
  } catch (error) {
    await db.update(notificationDeliveries).set({
      status: "failed",
      errorMessage: safeProviderError(error),
    }).where(eq(notificationDeliveries.id, delivery.id));
    log.warn("Notification delivery failed", {
      deliveryId: delivery.id,
      channel: delivery.channel,
      attempts,
      error: safeProviderError(error),
    });
  }
}

export async function dispatchPendingDeliveries() {
  const rows = await getDb().select({
    delivery: notificationDeliveries,
    notification: notifications,
    recipient: users,
  }).from(notificationDeliveries)
    .innerJoin(notifications, eq(notificationDeliveries.notificationId, notifications.id))
    .innerJoin(users, eq(notifications.userId, users.id))
    .where(or(
      eq(notificationDeliveries.status, "queued"),
      and(eq(notificationDeliveries.status, "failed"), lt(notificationDeliveries.attempts, 3)),
    ))
    .orderBy(asc(notificationDeliveries.createdAt))
    .limit(50);

  for (const row of rows) await deliver(row);
  return { processed: rows.length, providers: notificationProviderStatus() };
}

let workerTimer: NodeJS.Timeout | null = null;
let workerRunning = false;

export function startNotificationWorker() {
  if (workerTimer) return;
  workerTimer = setInterval(async () => {
    if (workerRunning) return;
    workerRunning = true;
    try {
      await dispatchPendingDeliveries();
    } catch (error) {
      log.error("Notification worker failed", { error: safeProviderError(error) });
    } finally {
      workerRunning = false;
    }
  }, 60_000);
  workerTimer.unref();
}
