import { formatDbError, isTransientDbError } from "./dbErrors";

export const STARTUP_DB_RETRY = {
  // Stay inside Railway's 300s healthcheck window so migrate.js can finish and
  // boot.js can bind the port before the deploy healthcheck expires.
  maxDurationMs: 180_000,
  initialDelayMs: 1_000,
  maxDelayMs: 15_000,
} as const;

export type DbRetryOptions = {
  maxDurationMs?: number;
  initialDelayMs?: number;
  maxDelayMs?: number;
  now?: () => number;
  sleep?: (ms: number) => Promise<void>;
  reset?: () => Promise<void>;
  onRetry?: (info: {
    attempt: number;
    delayMs: number;
    error: Record<string, unknown>;
  }) => void;
};

function defaultSleep(ms: number): Promise<void> {
  return new Promise((resolve) => {
    setTimeout(resolve, ms);
  });
}

export async function withTransientDbRetry<T>(
  operation: () => Promise<T>,
  options: DbRetryOptions = {},
): Promise<T> {
  const maxDurationMs = options.maxDurationMs ?? STARTUP_DB_RETRY.maxDurationMs;
  const initialDelayMs = options.initialDelayMs ?? STARTUP_DB_RETRY.initialDelayMs;
  const maxDelayMs = options.maxDelayMs ?? STARTUP_DB_RETRY.maxDelayMs;
  const now = options.now ?? Date.now;
  const sleep = options.sleep ?? defaultSleep;
  const started = now();
  let attempt = 0;
  let delayMs = initialDelayMs;

  for (;;) {
    attempt += 1;
    try {
      return await operation();
    } catch (error) {
      const elapsedMs = now() - started;
      const remainingMs = maxDurationMs - elapsedMs;
      if (!isTransientDbError(error) || remainingMs <= 0) {
        throw error;
      }
      const waitMs = Math.min(delayMs, maxDelayMs, remainingMs);
      options.onRetry?.({
        attempt,
        delayMs: waitMs,
        error: formatDbError(error),
      });
      await options.reset?.();
      await sleep(waitMs);
      delayMs = Math.min(delayMs * 2, maxDelayMs);
    }
  }
}
