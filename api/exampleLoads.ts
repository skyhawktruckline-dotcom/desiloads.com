import { inArray } from "drizzle-orm";
import { loads } from "@db/schema";
import { exampleLoadRows } from "@db/exampleLoads";
import { getDb } from "./queries/connection";
import { log } from "./lib/logger";

export const EXAMPLE_PREFIX = "EX-";

export function hideExampleLoads() {
  return process.env.HIDE_EXAMPLE_LOADS === "1";
}

/** Insert any missing example loads. Idempotent (keyed on the EX- reference). Only runs when SEED_EXAMPLE_LOADS=1. */
export async function seedExampleLoadsIfEnabled() {
  if (process.env.SEED_EXAMPLE_LOADS !== "1") return;
  const rows = exampleLoadRows();
  const db = getDb();
  const existing = await db.select({ reference: loads.reference }).from(loads).where(inArray(loads.reference, rows.map((r) => r.reference)));
  const have = new Set(existing.map((r) => r.reference));
  const missing = rows.filter((r) => !have.has(r.reference));
  if (missing.length) await db.insert(loads).values(missing);
  log.info("Example loads seeded", { inserted: missing.length, alreadyPresent: have.size });
}
