import { randomUUID } from "node:crypto";
import { eq } from "drizzle-orm";
import { localAccounts, users } from "@db/schema";
import { getDb } from "./connection";

export function normalizeEmail(email: string): string {
  return email.trim().toLowerCase();
}

function isAdminEmail(email: string): boolean {
  return (process.env.ADMIN_EMAILS ?? "")
    .split(",")
    .map(normalizeEmail)
    .filter(Boolean)
    .includes(email);
}

export async function findLocalAccountByEmail(email: string) {
  const rows = await getDb()
    .select()
    .from(localAccounts)
    .where(eq(localAccounts.email, normalizeEmail(email)))
    .limit(1);
  return rows.at(0);
}

export async function findUserById(userId: number) {
  const rows = await getDb()
    .select()
    .from(users)
    .where(eq(users.id, userId))
    .limit(1);
  return rows.at(0);
}

export async function createLocalAccount(data: {
  name: string;
  email: string;
  passwordHash: string;
}): Promise<number> {
  const email = normalizeEmail(data.email);
  const db = getDb();

  return db.transaction(async (tx) => {
    const existingUsers = await tx
      .select()
      .from(users)
      .where(eq(users.email, email))
      .limit(1);
    const existingUser = existingUsers.at(0);

    if (existingUser) {
      await tx.insert(localAccounts).values({
        userId: existingUser.id,
        email,
        passwordHash: data.passwordHash,
      });
      await tx
        .update(users)
        .set({ name: data.name.trim(), lastSignInAt: new Date() })
        .where(eq(users.id, existingUser.id));
      return existingUser.id;
    }

    const [{ id }] = await tx
      .insert(users)
      .values({
        unionId: `local:${randomUUID()}`,
        name: data.name.trim(),
        email,
        role: isAdminEmail(email) ? "admin" : "user",
        lastSignInAt: new Date(),
      })
      .$returningId();

    await tx.insert(localAccounts).values({
      userId: id,
      email,
      passwordHash: data.passwordHash,
    });

    return id;
  });
}

export async function markUserSignedIn(userId: number): Promise<void> {
  await getDb()
    .update(users)
    .set({ lastSignInAt: new Date() })
    .where(eq(users.id, userId));
}
