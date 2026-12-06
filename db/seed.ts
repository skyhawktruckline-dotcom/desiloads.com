import { getDb } from "../api/queries/connection";
import { inArray } from "drizzle-orm";
import { demoLoads } from "./demoLoads";
import { loads } from "./schema";

async function seed() {
  const db = getDb();
  console.log("Seeding preserved demonstration loads...");
  const references = demoLoads.map((load) => load.reference);
  const existing = await db.select({ reference: loads.reference }).from(loads).where(inArray(loads.reference, references));
  const existingReferences = new Set(existing.map((row) => row.reference));
  const missing = demoLoads.filter((load) => !existingReferences.has(load.reference)).map((load) => ({
    ...load,
    pickupAt: new Date(load.pickupAt),
    deliveryAt: new Date(load.deliveryAt),
    createdAt: new Date(load.createdAt),
  }));
  if (missing.length) await db.insert(loads).values(missing);
  console.log(`Done. Added ${missing.length}; preserved ${existing.length} existing loads.`);
  process.exit(0);
}

seed().catch((error) => {
  console.error(error);
  process.exit(1);
});
