import { createHash } from "node:crypto";
import { and, eq, gt } from "drizzle-orm";
import { TRPCError } from "@trpc/server";
import { getDb } from "./queries/connection";
import { sessions, users, type User } from "@db/schema";
import type { TrpcContext } from "./context";
import { createSessionToken } from "./password";
import { env } from "./lib/env";

const COOKIE_NAME = "desiloads_sid";
const SESSION_DAYS = 30;

function tokenHash(token: string) {
  return createHash("sha256").update(token).digest("hex");
}

function readCookie(req: Request, name: string) {
  const cookies = req.headers.get("cookie") ?? "";
  for (const part of cookies.split(";")) {
    const [key, ...value] = part.trim().split("=");
    if (key === name) return decodeURIComponent(value.join("="));
  }
  return null;
}

function cookieString(value: string, maxAge: number) {
  return [
    `${COOKIE_NAME}=${encodeURIComponent(value)}`,
    "Path=/",
    "HttpOnly",
    "SameSite=Lax",
    `Max-Age=${maxAge}`,
    env.isProduction ? "Secure" : "",
  ].filter(Boolean).join("; ");
}

export type SessionUser = Omit<User, "passwordHash">;

export async function getSessionUser(ctx: TrpcContext): Promise<SessionUser | null> {
  const token = readCookie(ctx.req, COOKIE_NAME);
  if (!token) return null;
  const db = getDb();
  const rows = await db.select({ user: users, session: sessions })
    .from(sessions)
    .innerJoin(users, eq(sessions.userId, users.id))
    .where(and(eq(sessions.tokenHash, tokenHash(token)), gt(sessions.expiresAt, new Date())))
    .limit(1);
  const row = rows[0];
  if (!row) return null;
  const { passwordHash: _passwordHash, ...safeUser } = row.user;
  void _passwordHash;
  return safeUser;
}

export async function requireUser(ctx: TrpcContext) {
  const user = await getSessionUser(ctx);
  if (!user) throw new TRPCError({ code: "UNAUTHORIZED", message: "Sign in to continue." });
  return user;
}

export async function startSession(ctx: TrpcContext, userId: number) {
  const token = createSessionToken();
  const expiresAt = new Date(Date.now() + SESSION_DAYS * 24 * 60 * 60 * 1000);
  await getDb().insert(sessions).values({ userId, tokenHash: tokenHash(token), expiresAt });
  ctx.resHeaders.append("Set-Cookie", cookieString(token, SESSION_DAYS * 24 * 60 * 60));
}

export async function endSession(ctx: TrpcContext) {
  const token = readCookie(ctx.req, COOKIE_NAME);
  if (token) await getDb().delete(sessions).where(eq(sessions.tokenHash, tokenHash(token)));
  ctx.resHeaders.append("Set-Cookie", cookieString("", 0));
}
