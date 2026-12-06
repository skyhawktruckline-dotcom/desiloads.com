import { and, desc, eq, inArray, isNull } from "drizzle-orm";
import { TRPCError } from "@trpc/server";
import { z } from "zod";
import { createRouter, publicQuery } from "./middleware";
import { getDb } from "./queries/connection";
import {
  loads,
  notificationDeliveries,
  notificationPreferences,
  notifications,
  phoneVerifications,
  savedSearches,
  users,
} from "@db/schema";
import { requireUser } from "./session";
import { notificationProviderStatus, safeProviderError, sendSmsMessage, smsProviderConfigured } from "./notificationProviders";
import { log } from "./lib/logger";
import {
  newPhoneVerificationCode,
  normalizePhone,
  PHONE_VERIFICATION_MAX_ATTEMPTS,
  PHONE_VERIFICATION_MINUTES,
  phoneCodeMatches,
  phoneVerificationHash,
} from "./phoneVerification";

async function ensurePreferences(userId: number) {
  const db = getDb();
  let preferences = await db.query.notificationPreferences.findFirst({
    where: eq(notificationPreferences.userId, userId),
  });
  if (!preferences) {
    await db.insert(notificationPreferences).values({ userId }).onDuplicateKeyUpdate({
      set: { userId },
    });
    preferences = await db.query.notificationPreferences.findFirst({
      where: eq(notificationPreferences.userId, userId),
    });
  }
  if (!preferences) throw new TRPCError({ code: "INTERNAL_SERVER_ERROR" });
  return preferences;
}

export const notificationsRouter = createRouter({
  settings: publicQuery.query(async ({ ctx }) => {
    const user = await requireUser(ctx);
    const preferences = await ensurePreferences(user.id);
    return {
      phone: user.phone,
      phoneVerifiedAt: user.phoneVerifiedAt,
      preferences,
      providers: notificationProviderStatus(),
    };
  }),

  requestPhoneCode: publicQuery.input(z.object({ phone: z.string().trim().min(7).max(30) }))
    .mutation(async ({ ctx, input }) => {
      const user = await requireUser(ctx);
      let phone: string;
      try {
        phone = normalizePhone(input.phone);
      } catch (error) {
        throw new TRPCError({ code: "BAD_REQUEST", message: error instanceof Error ? error.message : "Enter a valid phone number." });
      }
      if (!smsProviderConfigured() && process.env.NODE_ENV === "production") {
        throw new TRPCError({
          code: "PRECONDITION_FAILED",
          message: "Text messaging is not configured on this deployment yet. In-site and email alerts remain available.",
        });
      }

      const db = getDb();
      const recent = await db.query.phoneVerifications.findFirst({ where: eq(phoneVerifications.userId, user.id) });
      if (recent && recent.createdAt.getTime() > Date.now() - 60_000) {
        throw new TRPCError({ code: "TOO_MANY_REQUESTS", message: "Please wait one minute before requesting another code." });
      }

      const code = newPhoneVerificationCode();
      const values = {
        userId: user.id,
        phone,
        codeHash: phoneVerificationHash(user.id, phone, code),
        attempts: 0,
        expiresAt: new Date(Date.now() + PHONE_VERIFICATION_MINUTES * 60_000),
        createdAt: new Date(),
      };
      await db.insert(phoneVerifications).values(values).onDuplicateKeyUpdate({
        set: {
          phone: values.phone,
          codeHash: values.codeHash,
          attempts: 0,
          expiresAt: values.expiresAt,
          createdAt: values.createdAt,
        },
      });
      await db.update(users).set({ phone, phoneVerifiedAt: null }).where(eq(users.id, user.id));
      const currentPreferences = await ensurePreferences(user.id);
      await db.update(notificationPreferences).set({
        smsEnabled: false,
        smsConsentAt: user.phone === phone ? currentPreferences.smsConsentAt : null,
      }).where(eq(notificationPreferences.userId, user.id));

      if (smsProviderConfigured()) {
        try {
          await sendSmsMessage({
            to: phone,
            body: `Your DesiLoads verification code is ${code}. It expires in ${PHONE_VERIFICATION_MINUTES} minutes.`,
          });
        } catch (error) {
          log.warn("Phone verification SMS failed", { userId: user.id, error: safeProviderError(error) });
          throw new TRPCError({
            code: "INTERNAL_SERVER_ERROR",
            message: "The SMS provider could not send the code. Please wait a moment and try again.",
          });
        }
        return { sent: true as const, developmentCode: null };
      }
      return { sent: false as const, developmentCode: code };
    }),

  confirmPhoneCode: publicQuery.input(z.object({ code: z.string().trim().regex(/^\d{6}$/) }))
    .mutation(async ({ ctx, input }) => {
      const user = await requireUser(ctx);
      const db = getDb();
      const challenge = await db.query.phoneVerifications.findFirst({ where: eq(phoneVerifications.userId, user.id) });
      if (!challenge || challenge.expiresAt <= new Date()) {
        if (challenge) await db.delete(phoneVerifications).where(eq(phoneVerifications.id, challenge.id));
        throw new TRPCError({ code: "BAD_REQUEST", message: "This verification code has expired. Request a new one." });
      }
      if (challenge.attempts >= PHONE_VERIFICATION_MAX_ATTEMPTS) {
        throw new TRPCError({ code: "TOO_MANY_REQUESTS", message: "Too many attempts. Request a new verification code." });
      }
      const actualHash = phoneVerificationHash(user.id, challenge.phone, input.code);
      if (!phoneCodeMatches(challenge.codeHash, actualHash)) {
        await db.update(phoneVerifications).set({ attempts: challenge.attempts + 1 })
          .where(eq(phoneVerifications.id, challenge.id));
        throw new TRPCError({ code: "BAD_REQUEST", message: "That code does not match. Check it and try again." });
      }
      await db.transaction(async (tx) => {
        await tx.update(users).set({ phone: challenge.phone, phoneVerifiedAt: new Date() })
          .where(eq(users.id, user.id));
        await tx.delete(phoneVerifications).where(eq(phoneVerifications.id, challenge.id));
      });
      await ensurePreferences(user.id);
      return { verified: true as const, phone: challenge.phone };
    }),

  updatePreferences: publicQuery.input(z.object({
    emailEnabled: z.boolean(),
    smsEnabled: z.boolean(),
    smsConsent: z.boolean().optional(),
  })).mutation(async ({ ctx, input }) => {
    const user = await requireUser(ctx);
    if (input.smsEnabled && (!user.phone || !user.phoneVerifiedAt)) {
      throw new TRPCError({ code: "PRECONDITION_FAILED", message: "Verify your mobile number before turning on text alerts." });
    }
    const current = await ensurePreferences(user.id);
    if (input.smsEnabled && (!current.smsConsentAt || current.smsOptedOutAt) && !input.smsConsent) {
      throw new TRPCError({ code: "PRECONDITION_FAILED", message: "Confirm that you agree to receive load-match text messages." });
    }
    await getDb().update(notificationPreferences).set({
      emailEnabled: input.emailEnabled,
      smsEnabled: input.smsEnabled,
      smsConsentAt: input.smsEnabled && input.smsConsent ? new Date() : current.smsConsentAt,
      smsOptedOutAt: input.smsEnabled && input.smsConsent ? null : current.smsOptedOutAt,
    }).where(eq(notificationPreferences.userId, user.id));
    return ensurePreferences(user.id);
  }),

  list: publicQuery.query(async ({ ctx }) => {
    const user = await requireUser(ctx);
    const db = getDb();
    const rows = await db.select({
      notification: notifications,
      load: loads,
      savedSearch: savedSearches,
    }).from(notifications)
      .innerJoin(loads, eq(notifications.loadId, loads.id))
      .innerJoin(savedSearches, eq(notifications.savedSearchId, savedSearches.id))
      .where(eq(notifications.userId, user.id))
      .orderBy(desc(notifications.createdAt))
      .limit(60);
    if (!rows.length) return [];

    const deliveries = await db.select().from(notificationDeliveries)
      .where(inArray(notificationDeliveries.notificationId, rows.map((row) => row.notification.id)));
    return rows.map((row) => ({
      ...row,
      deliveries: deliveries.filter((delivery) => delivery.notificationId === row.notification.id),
    }));
  }),

  unreadCount: publicQuery.query(async ({ ctx }) => {
    const user = await requireUser(ctx);
    const unread = await getDb().select({ id: notifications.id }).from(notifications)
      .where(and(eq(notifications.userId, user.id), isNull(notifications.readAt)))
      .limit(100);
    return { count: unread.length };
  }),

  markRead: publicQuery.input(z.object({ id: z.number().int().positive() })).mutation(async ({ ctx, input }) => {
    const user = await requireUser(ctx);
    await getDb().update(notifications).set({ readAt: new Date() })
      .where(and(eq(notifications.id, input.id), eq(notifications.userId, user.id)));
    return { ok: true };
  }),

  markAllRead: publicQuery.mutation(async ({ ctx }) => {
    const user = await requireUser(ctx);
    await getDb().update(notifications).set({ readAt: new Date() })
      .where(and(eq(notifications.userId, user.id), isNull(notifications.readAt)));
    return { ok: true };
  }),
});
