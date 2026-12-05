import {
  createHash,
  randomBytes,
  scrypt as scryptCallback,
  timingSafeEqual,
} from "node:crypto";
import { promisify } from "node:util";
import * as cookie from "cookie";
import { and, eq, gt } from "drizzle-orm";
import { Session } from "@contracts/constants";
import { authSessions, users } from "@db/schema";
import { getSessionCookieOptions } from "./lib/cookies";
import { getDb } from "./queries/connection";

const scrypt = promisify(scryptCallback);
const PASSWORD_KEY_LENGTH = 64;

function tokenDigest(token: string): string {
  return createHash("sha256").update(token).digest("hex");
}

export async function hashPassword(password: string): Promise<string> {
  const salt = randomBytes(16);
  const derived = (await scrypt(password, salt, PASSWORD_KEY_LENGTH)) as Buffer;
  return `scrypt$${salt.toString("hex")}$${derived.toString("hex")}`;
}

export async function verifyPassword(
  password: string,
  storedHash: string,
): Promise<boolean> {
  try {
    const [algorithm, saltHex, hashHex] = storedHash.split("$");
    if (algorithm !== "scrypt" || !saltHex || !hashHex) return false;

    const expected = Buffer.from(hashHex, "hex");
    if (expected.length !== PASSWORD_KEY_LENGTH) return false;

    const derived = (await scrypt(
      password,
      Buffer.from(saltHex, "hex"),
      expected.length,
    )) as Buffer;

    return derived.length === expected.length && timingSafeEqual(derived, expected);
  } catch {
    return false;
  }
}

function appendSessionCookie(
  reqHeaders: Headers,
  resHeaders: Headers,
  token: string,
  maxAge: number,
): void {
  const options = getSessionCookieOptions(reqHeaders);
  resHeaders.append(
    "set-cookie",
    cookie.serialize(Session.cookieName, token, {
      httpOnly: options.httpOnly,
      path: options.path,
      sameSite: options.sameSite?.toLowerCase() as "lax",
      secure: options.secure,
      maxAge,
    }),
  );
}

export async function issueSession(
  userId: number,
  reqHeaders: Headers,
  resHeaders: Headers,
): Promise<void> {
  const token = randomBytes(32).toString("base64url");
  const expiresAt = new Date(Date.now() + Session.maxAgeMs);

  await getDb().insert(authSessions).values({
    tokenHash: tokenDigest(token),
    userId,
    expiresAt,
  });

  appendSessionCookie(
    reqHeaders,
    resHeaders,
    token,
    Math.floor(Session.maxAgeMs / 1000),
  );
}

export async function authenticateRequest(headers: Headers) {
  const token = cookie.parse(headers.get("cookie") || "")[Session.cookieName];
  if (!token) return undefined;

  const rows = await getDb()
    .select({ user: users })
    .from(authSessions)
    .innerJoin(users, eq(authSessions.userId, users.id))
    .where(
      and(
        eq(authSessions.tokenHash, tokenDigest(token)),
        gt(authSessions.expiresAt, new Date()),
      ),
    )
    .limit(1);

  return rows.at(0)?.user;
}

export async function destroySession(
  reqHeaders: Headers,
  resHeaders: Headers,
): Promise<void> {
  const token = cookie.parse(reqHeaders.get("cookie") || "")[Session.cookieName];
  if (token) {
    await getDb()
      .delete(authSessions)
      .where(eq(authSessions.tokenHash, tokenDigest(token)));
  }
  appendSessionCookie(reqHeaders, resHeaders, "", 0);
}
