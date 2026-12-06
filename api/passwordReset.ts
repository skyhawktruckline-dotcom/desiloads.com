import { createHash } from "node:crypto";

export const PASSWORD_RESET_TTL_MS = 30 * 60 * 1000;

export function hashPasswordResetToken(token: string) {
  return createHash("sha256").update(token).digest("hex");
}

export function buildPasswordResetUrl(
  requestUrl: string,
  token: string,
  configuredOrigin = process.env.PUBLIC_APP_URL,
) {
  const base = configuredOrigin?.trim() || new URL(requestUrl).origin;
  const url = new URL("/reset-password", base);
  if (url.protocol !== "https:" && url.protocol !== "http:") {
    throw new Error("Password reset links require an HTTP(S) site URL.");
  }
  url.searchParams.set("token", token);
  return url.toString();
}

export function passwordResetEmailText(name: string, resetUrl: string) {
  return [
    `Hello ${name},`,
    "",
    "We received a request to reset your DesiLoads password.",
    "",
    `Reset your password: ${resetUrl}`,
    "",
    "This link expires in 30 minutes and can be used only once.",
    "If you did not request this, you can ignore this email. Your password will not change.",
    "",
    "DesiLoads",
  ].join("\n");
}
