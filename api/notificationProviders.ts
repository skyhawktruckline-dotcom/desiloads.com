import nodemailer from "nodemailer";
import twilio from "twilio";

export function emailProviderConfigured() {
  return Boolean(process.env.SMTP_URL && process.env.SMTP_FROM);
}

export function smsProviderConfigured() {
  return Boolean(
    process.env.TWILIO_ACCOUNT_SID
    && process.env.TWILIO_AUTH_TOKEN
    && process.env.TWILIO_FROM_NUMBER,
  );
}

export function notificationProviderStatus() {
  return {
    emailConfigured: emailProviderConfigured(),
    smsConfigured: smsProviderConfigured(),
  };
}

export async function sendEmailMessage(input: { to: string; subject: string; text: string }) {
  if (!emailProviderConfigured()) throw new Error("Email delivery is not configured on this deployment.");
  const transporter = nodemailer.createTransport(process.env.SMTP_URL!);
  const result = await transporter.sendMail({
    from: process.env.SMTP_FROM!,
    to: input.to,
    subject: input.subject,
    text: input.text,
  });
  return { provider: "smtp", providerMessageId: result.messageId || null };
}

export async function sendSmsMessage(input: { to: string; body: string }) {
  if (!smsProviderConfigured()) throw new Error("SMS delivery is not configured on this deployment.");
  const client = twilio(process.env.TWILIO_ACCOUNT_SID!, process.env.TWILIO_AUTH_TOKEN!);
  const result = await client.messages.create({
    to: input.to,
    from: process.env.TWILIO_FROM_NUMBER!,
    body: input.body,
  });
  return { provider: "twilio", providerMessageId: result.sid };
}

export function safeProviderError(error: unknown) {
  const message = error instanceof Error ? error.message : String(error);
  return message.replace(/(sk|rk|pk)_(live|test)_[A-Za-z0-9]+/g, "[redacted]").slice(0, 500);
}
