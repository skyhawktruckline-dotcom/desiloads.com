import { describe, expect, it } from "vitest";
import { hashPassword, verifyPassword } from "./localAuth";

const password = "a-long-test-password";

describe("local account passwords", () => {
  it("verifies the correct password", async () => {
    const stored = await hashPassword(password);
    expect(stored.startsWith("scrypt$")).toBe(true);
    expect(stored).not.toContain(password);
    await expect(verifyPassword(password, stored)).resolves.toBe(true);
  });

  it("rejects an incorrect password", async () => {
    const stored = await hashPassword(password);
    await expect(verifyPassword(`${password}-wrong`, stored)).resolves.toBe(false);
  });

  it("uses a unique salt for each password hash", async () => {
    const first = await hashPassword(password);
    const second = await hashPassword(password);
    expect(first).not.toBe(second);
  });

  it("rejects malformed stored hashes", async () => {
    await expect(verifyPassword(password, "not-a-valid-hash")).resolves.toBe(false);
  });
});
