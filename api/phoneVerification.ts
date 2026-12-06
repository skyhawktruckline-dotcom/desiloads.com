import { createHmac, randomInt, timingSafeEqual } from "node:crypto";

export const PHONE_VERIFICATION_MINUTES = 10;
export const PHONE_VERIFICATION_MAX_ATTEMPTS = 5;

export function normalizePhone(value: string) {
  const compact = value.trim().replace(/[\s().-]/g, "");
  const withCountry = /^\d{10}$/.test(compact)
    ? `+1${compact}`
    : /^1\d{10}$/.test(compact)
      ? `+${compact}`
      : compact;
  if (!/^\+[1-9]\d{7,14}$/.test(withCountry)) {
    throw new Error("Enter a valid mobile number with its country code, for example +1 416 555 0123.");
  }
  return withCountry;
}

export function newPhoneVerificationCode() {
  return randomInt(0, 1_000_000).toString().padStart(6, "0");
}

export function phoneVerificationHash(userId: number, phone: string, code: string) {
  const secret = process.env.PHONE_VERIFICATION_SECRET
    || process.env.APP_SECRET
    || "desiloads-development-phone-verification";
  return createHmac("sha256", secret).update(`${userId}:${phone}:${code}`).digest("hex");
}

export function phoneCodeMatches(expectedHash: string, actualHash: string) {
  const expected = Buffer.from(expectedHash, "hex");
  const actual = Buffer.from(actualHash, "hex");
  return expected.length === actual.length && timingSafeEqual(expected, actual);
}

export function maskPhone(phone: string) {
  if (phone.length < 7) return "Verified phone";
  return `${phone.slice(0, 3)} ••• ••${phone.slice(-2)}`;
}
