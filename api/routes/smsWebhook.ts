import type { Context } from "hono";
import twilio from "twilio";
import { eq } from "drizzle-orm";
import { getDb } from "../queries/connection";
import { notificationPreferences, users } from "@db/schema";

const STOP_WORDS = new Set(["stop", "stopall", "unsubscribe", "cancel", "end", "quit"]);

export async function smsWebhookHandler(c: Context) {
  const authToken = process.env.TWILIO_AUTH_TOKEN;
  if (!authToken) return c.json({ error: "SMS webhooks are not configured." }, 503);
  const signature = c.req.header("x-twilio-signature");
  if (!signature) return c.json({ error: "Missing Twilio signature." }, 400);

  const parsed = await c.req.parseBody();
  const params = Object.fromEntries(
    Object.entries(parsed).filter((entry): entry is [string, string] => typeof entry[1] === "string"),
  );
  const url = new URL(c.req.url);
  if (process.env.PUBLIC_APP_URL) {
    const publicUrl = new URL(process.env.PUBLIC_APP_URL);
    url.protocol = publicUrl.protocol;
    url.host = publicUrl.host;
  } else {
    url.protocol = `${c.req.header("x-forwarded-proto") || url.protocol.replace(":", "")}:`;
    url.host = c.req.header("x-forwarded-host") || url.host;
  }
  if (!twilio.validateRequest(authToken, signature, url.toString(), params)) {
    return c.json({ error: "Invalid Twilio signature." }, 403);
  }

  const from = params.From;
  const message = params.Body?.trim().toLowerCase();
  if (from && message && STOP_WORDS.has(message)) {
    const db = getDb();
    const recipients = await db.select({ id: users.id }).from(users).where(eq(users.phone, from));
    for (const recipient of recipients) {
      await db.insert(notificationPreferences).values({
        userId: recipient.id,
        smsEnabled: false,
        smsOptedOutAt: new Date(),
      }).onDuplicateKeyUpdate({
        set: { smsEnabled: false, smsOptedOutAt: new Date() },
      });
    }
  }

  return c.body("<Response />", 200, { "Content-Type": "text/xml" });
}
