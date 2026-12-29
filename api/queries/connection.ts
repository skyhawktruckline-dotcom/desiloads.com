import { sql } from "drizzle-orm";
import { drizzle } from "drizzle-orm/mysql2";
import { env } from "../lib/env";
import * as schema from "@db/schema";
import * as relations from "@db/relations";

const fullSchema = { ...schema, ...relations };

let instance: ReturnType<typeof drizzle<typeof fullSchema>> | undefined;

export function getDb() {
  if (!instance) {
    instance = drizzle(env.databaseUrl, {
      mode: "planetscale",
      schema: fullSchema,
    });
  }
  return instance;
}

export async function closeDb() {
  const current = instance;
  instance = undefined;
  const client = current?.$client as { end?: () => Promise<unknown> } | undefined;
  if (!client?.end) return;
  try {
    await client.end();
  } catch {
    // The pool may already be unusable after a fatal connection error.
  }
}

export async function pingDb() {
  await getDb().execute(sql`select 1`);
}
