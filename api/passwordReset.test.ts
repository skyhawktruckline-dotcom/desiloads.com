import { describe, expect, it } from "vitest";
import {
  buildPasswordResetUrl,
  hashPasswordResetToken,
  PASSWORD_RESET_TTL_MS,
  passwordResetEmailText,
} from "./passwordReset";

describe("password reset security helpers", () => {
  it("stores only a deterministic SHA-256 digest of a token", () => {
    const token = "a-secure-random-token";
    const digest = hashPasswordResetToken(token);
    expect(digest).toMatch(/^[a-f0-9]{64}$/);
    expect(digest).toBe(hashPasswordResetToken(token));
    expect(digest).not.toContain(token);
  });

  it("uses the configured public site origin for email links", () => {
    const url = new URL(buildPasswordResetUrl(
      "http://internal:3000/api/trpc/auth.requestPasswordReset",
      "abc_123-token",
      "https://desiloads.com/",
    ));
    expect(url.origin).toBe("https://desiloads.com");
    expect(url.pathname).toBe("/reset-password");
    expect(url.searchParams.get("token")).toBe("abc_123-token");
  });

  it("falls back to the current request origin", () => {
    const url = new URL(buildPasswordResetUrl(
      "https://www.desiloads.com/api/trpc/auth.requestPasswordReset",
      "token",
      "",
    ));
    expect(url.origin).toBe("https://www.desiloads.com");
    expect(url.pathname).toBe("/reset-password");
  });

  it("rejects non-web link schemes", () => {
    expect(() => buildPasswordResetUrl("https://desiloads.com", "token", "file:///tmp")).toThrow();
  });

  it("uses a 30-minute expiry and explains that links are single-use", () => {
    expect(PASSWORD_RESET_TTL_MS).toBe(30 * 60 * 1000);
    const message = passwordResetEmailText("Avery", "https://desiloads.com/reset-password?token=private");
    expect(message).toContain("Hello Avery");
    expect(message).toContain("30 minutes");
    expect(message).toContain("only once");
    expect(message).toContain("Your password will not change");
  });
});
