import { TRPCError } from "@trpc/server";

type Bucket = { count: number; resetAt: number };
const buckets = new Map<string, Bucket>();

function clientIp(headers: Headers): string {
  return headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "unknown";
}

export function enforceAuthRateLimit(options: {
  headers: Headers;
  scope: "login" | "register";
  identifier: string;
  limit: number;
  windowMs: number;
}): void {
  const now = Date.now();
  if (buckets.size > 5000) {
    for (const [key, bucket] of buckets) {
      if (bucket.resetAt <= now) buckets.delete(key);
    }
  }

  const key = `${options.scope}:${clientIp(options.headers)}:${options.identifier}`;
  const current = buckets.get(key);
  const bucket = current && current.resetAt > now
    ? current
    : { count: 0, resetAt: now + options.windowMs };

  if (bucket.count >= options.limit) {
    throw new TRPCError({
      code: "TOO_MANY_REQUESTS",
      message: "Too many attempts. Please wait and try again.",
    });
  }

  bucket.count += 1;
  buckets.set(key, bucket);
}

export function clearAuthRateLimit(
  headers: Headers,
  scope: "login" | "register",
  identifier: string,
): void {
  buckets.delete(`${scope}:${clientIp(headers)}:${identifier}`);
}
