import { describe, expect, it, vi } from "vitest";
import { formatDbError, isTransientDbError, redactDbText } from "./dbErrors";
import { withTransientDbRetry } from "./dbRetry";

function drizzleQueryError(cause: unknown) {
  const error = new Error("Failed query: select `TABLE_NAME` from `information_schema`.`TABLES`\nparams: desiloads,users");
  (error as Error & { cause: unknown }).cause = cause;
  return error;
}

describe("database error classification", () => {
  it("treats wrapped MySQL connection failures as transient", () => {
    const cause = Object.assign(new Error("connect ECONNREFUSED 10.0.0.8:3306"), {
      code: "ECONNREFUSED",
      errno: -111,
    });
    expect(isTransientDbError(drizzleQueryError(cause))).toBe(true);
  });

  it("treats aborted or lost MySQL connections as transient", () => {
    const cause = Object.assign(new Error("Connection lost: The server closed the connection."), {
      code: "PROTOCOL_CONNECTION_LOST",
      fatal: true,
    });
    expect(isTransientDbError(drizzleQueryError(cause))).toBe(true);
  });

  it("does not retry schema or credential failures", () => {
    expect(isTransientDbError(new Error("The existing Railway database does not match the reviewed legacy schema."))).toBe(false);
    const denied = Object.assign(new Error("Access denied for user 'app'@'10.0.0.8'"), {
      code: "ER_ACCESS_DENIED_ERROR",
      errno: 1045,
    });
    expect(isTransientDbError(drizzleQueryError(denied))).toBe(false);
  });

  it("logs the underlying cause without credentials or connection strings", () => {
    const cause = Object.assign(
      new Error("connect ECONNREFUSED mysql://app:super-secret@host:3306/desiloads"),
      { code: "ECONNREFUSED", errno: -111 },
    );
    const formatted = formatDbError(drizzleQueryError(cause));
    expect(formatted).toMatchObject({
      error: "Failed query: select `TABLE_NAME` from `information_schema`.`TABLES`",
      causeCode: "ECONNREFUSED",
      errno: -111,
    });
    expect(String(formatted.causeMessage)).toContain("mysql://<redacted>");
    expect(JSON.stringify(formatted)).not.toContain("super-secret");
    expect(JSON.stringify(formatted)).not.toContain("params:");
    expect(redactDbText("mysql://app:super-secret@host:3306/desiloads")).toBe("mysql://<redacted>");
  });
});

describe("startup database retry", () => {
  it("retries transient failures and then succeeds", async () => {
    const operation = vi.fn()
      .mockRejectedValueOnce(Object.assign(new Error("connect ETIMEDOUT"), { code: "ETIMEDOUT" }))
      .mockRejectedValueOnce(Object.assign(new Error("Connection lost: The server closed the connection."), {
        code: "PROTOCOL_CONNECTION_LOST",
      }))
      .mockResolvedValueOnce("ok");
    const delays: number[] = [];
    const reset = vi.fn(async () => undefined);
    const retries: Array<{ error: Record<string, unknown> }> = [];
    let now = 0;

    await expect(withTransientDbRetry(operation, {
      maxDurationMs: 30_000,
      initialDelayMs: 100,
      maxDelayMs: 400,
      now: () => now,
      sleep: async (ms) => {
        delays.push(ms);
        now += ms;
      },
      reset,
      onRetry: (info) => {
        retries.push(info);
      },
    })).resolves.toBe("ok");

    expect(operation).toHaveBeenCalledTimes(3);
    expect(reset).toHaveBeenCalledTimes(2);
    expect(delays).toEqual([100, 200]);
    expect(retries).toHaveLength(2);
    expect(retries[0]?.error).toMatchObject({ causeCode: "ETIMEDOUT" });
  });

  it("does not retry non-transient migration errors", async () => {
    const operation = vi.fn().mockRejectedValue(
      new Error("The launch database upgrade is incomplete; automatic rerun was stopped safely."),
    );
    let slept = false;

    await expect(withTransientDbRetry(operation, {
      maxDurationMs: 30_000,
      sleep: async () => {
        slept = true;
      },
    })).rejects.toThrow("automatic rerun was stopped safely");

    expect(operation).toHaveBeenCalledTimes(1);
    expect(slept).toBe(false);
  });

  it("gives up after the retry window", async () => {
    const operation = vi.fn().mockRejectedValue(
      Object.assign(new Error("connect ECONNREFUSED"), { code: "ECONNREFUSED" }),
    );
    let now = 0;

    await expect(withTransientDbRetry(operation, {
      maxDurationMs: 250,
      initialDelayMs: 100,
      maxDelayMs: 100,
      now: () => now,
      sleep: async (ms) => {
        now += ms;
      },
    })).rejects.toMatchObject({ code: "ECONNREFUSED" });

    expect(operation.mock.calls.length).toBeGreaterThan(1);
    expect(now).toBeGreaterThanOrEqual(250);
  });
});
