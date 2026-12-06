import { describe, expect, it } from "vitest";
import { newPhoneVerificationCode, normalizePhone, phoneCodeMatches, phoneVerificationHash } from "./phoneVerification";

describe("phone verification", () => {
  it("normalizes US and Canadian numbers to E.164", () => {
    expect(normalizePhone("(416) 555-0123")).toBe("+14165550123");
    expect(normalizePhone("1 204 555 0199")).toBe("+12045550199");
    expect(normalizePhone("+44 20 7946 0958")).toBe("+442079460958");
  });

  it.each(["416555", "+0123456789", "not a phone"])("rejects invalid input: %s", (value) => {
    expect(() => normalizePhone(value)).toThrow();
  });

  it("creates six-digit codes and verifies hashes with constant-time comparison", () => {
    const code = newPhoneVerificationCode();
    expect(code).toMatch(/^\d{6}$/);
    const hash = phoneVerificationHash(1, "+14165550123", code);
    expect(phoneCodeMatches(hash, phoneVerificationHash(1, "+14165550123", code))).toBe(true);
    const wrongCode = ((Number(code) + 1) % 1_000_000).toString().padStart(6, "0");
    expect(phoneCodeMatches(hash, phoneVerificationHash(1, "+14165550123", wrongCode))).toBe(false);
  });
});
