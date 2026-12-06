import { and, desc, eq, gte, inArray, sql } from "drizzle-orm";
import { bigint, mysqlSchema, mysqlTable, serial, text, varchar } from "drizzle-orm/mysql-core";
import { readMigrationFiles } from "drizzle-orm/migrator";
import { env } from "./lib/env";
import { getDb } from "./queries/connection";

const migrationJournal = mysqlTable("__drizzle_migrations", {
  id: serial("id").primaryKey(),
  hash: text("hash").notNull(),
  createdAt: bigint("created_at", { mode: "number" }),
});

const informationSchema = mysqlSchema("information_schema");
const schemaTables = informationSchema.table("TABLES", {
  schema: varchar("TABLE_SCHEMA", { length: 64 }).notNull(),
  name: varchar("TABLE_NAME", { length: 64 }).notNull(),
});
const schemaColumns = informationSchema.table("COLUMNS", {
  schema: varchar("TABLE_SCHEMA", { length: 64 }).notNull(),
  table: varchar("TABLE_NAME", { length: 64 }).notNull(),
  name: varchar("COLUMN_NAME", { length: 64 }).notNull(),
});

const legacyTables = [
  "auth_sessions",
  "bookings",
  "launch_signups",
  "loads",
  "local_accounts",
  "saved_searches",
  "subscriptions",
  "users",
] as const;

const launchTables = [
  "sessions",
  "savedSearches",
  "notificationPreferences",
  "phoneVerifications",
  "notifications",
  "notificationDeliveries",
] as const;

const launchUserColumns = [
  "passwordHash",
  "company",
  "phone",
  "phoneVerifiedAt",
  "launchStartedAt",
  "launchEndsAt",
  "stripeCustomerId",
] as const;

const resetColumns = ["id", "userId", "tokenHash", "expiresAt", "usedAt", "createdAt"] as const;

function databaseName() {
  const name = decodeURIComponent(new URL(env.databaseUrl).pathname.replace(/^\/+/, ""));
  if (!name) throw new Error("DATABASE_URL must identify the application database.");
  return name;
}

async function tableNames(names: readonly string[]) {
  if (!names.length) return new Set<string>();
  const rows = await getDb().select({ name: schemaTables.name }).from(schemaTables).where(and(
    eq(schemaTables.schema, databaseName()),
    inArray(schemaTables.name, [...names]),
  ));
  return new Set(rows.map((row) => row.name));
}

async function columnNames(table: string, names: readonly string[]) {
  if (!names.length) return new Set<string>();
  const rows = await getDb().select({ name: schemaColumns.name }).from(schemaColumns).where(and(
    eq(schemaColumns.schema, databaseName()),
    eq(schemaColumns.table, table),
    inArray(schemaColumns.name, [...names]),
  ));
  return new Set(rows.map((row) => row.name));
}

function completeness(existing: Set<string>, required: readonly string[]) {
  const count = required.filter((name) => existing.has(name)).length;
  return count === 0 ? "absent" as const : count === required.length ? "complete" as const : "partial" as const;
}

/**
 * Reconcile only the journal for databases created by the original Railway app
 * with drizzle-kit push. No account tables or account rows are changed here.
 * A partially applied migration is stopped for review rather than rerun blindly.
 */
export async function reconcileProductionMigrationBaseline(migrationsFolder: string) {
  const migrations = readMigrationFiles({ migrationsFolder });
  const baseline = migrations.find((migration) => migration.folderMillis === 1796459959441);
  const launch = migrations.find((migration) => migration.folderMillis === 1796569365546);
  const reset = migrations.find((migration) => migration.folderMillis === 1796576600000);
  if (!baseline || !launch || !reset) throw new Error("The reviewed Railway migration entries are missing.");

  const existingTables = await tableNames([
    ...legacyTables,
    ...launchTables,
    "passwordResetTokens",
    "__drizzle_migrations",
  ]);
  // A genuinely empty database follows the normal 0000 -> 0001 -> 0002 path.
  if (!existingTables.has("users")) return;

  const legacyState = completeness(existingTables, legacyTables);
  if (legacyState !== "complete") {
    throw new Error("The existing Railway database does not match the reviewed legacy schema.");
  }

  const db = getDb();
  if (!existingTables.has("__drizzle_migrations")) {
    // Same journal DDL used by Drizzle's MySQL migrator. This is needed only for
    // legacy Railway databases that were created with schema push instead.
    await db.execute(sql`create table if not exists ${migrationJournal} (
      id serial primary key,
      hash text not null,
      created_at bigint
    )`);
  }
  const journalRows = await db.select({ createdAt: migrationJournal.createdAt }).from(migrationJournal)
    .orderBy(desc(migrationJournal.createdAt));
  const hasMarker = (timestamp: number) => journalRows.some((row) => Number(row.createdAt) === timestamp);
  const hasMarkerAtOrAfter = (timestamp: number) => journalRows.some((row) => Number(row.createdAt) >= timestamp);

  if (!hasMarker(baseline.folderMillis)) {
    await db.insert(migrationJournal).values({ hash: baseline.hash, createdAt: baseline.folderMillis });
  }

  const launchTableState = completeness(existingTables, launchTables);
  const launchColumnState = completeness(await columnNames("users", launchUserColumns), launchUserColumns);
  if (launchTableState === "partial" || launchColumnState === "partial"
    || (launchTableState === "complete" && launchColumnState !== "complete")
    || (launchTableState === "absent" && launchColumnState !== "absent")) {
    throw new Error("The launch database upgrade is incomplete; automatic rerun was stopped safely.");
  }

  if (launchTableState === "complete") {
    if (!hasMarker(launch.folderMillis)) {
      await db.insert(migrationJournal).values({ hash: launch.hash, createdAt: launch.folderMillis });
    }
  } else if (hasMarkerAtOrAfter(launch.folderMillis)) {
    // The schema proves these later entries were not applied. Removing only their
    // journal markers lets the reviewed migrations run; no business data is removed.
    await db.delete(migrationJournal).where(gte(migrationJournal.createdAt, launch.folderMillis));
  }

  const resetTableState = completeness(existingTables, ["passwordResetTokens"]);
  const resetColumnState = resetTableState === "absent"
    ? "absent" as const
    : completeness(await columnNames("passwordResetTokens", resetColumns), resetColumns);
  if (resetTableState === "partial" || resetColumnState === "partial") {
    throw new Error("The password-reset table is incomplete; automatic rerun was stopped safely.");
  }

  if (resetTableState === "complete") {
    if (!hasMarker(reset.folderMillis)) {
      await db.insert(migrationJournal).values({ hash: reset.hash, createdAt: reset.folderMillis });
    }
  } else if (launchTableState === "complete" && hasMarkerAtOrAfter(reset.folderMillis)) {
    await db.delete(migrationJournal).where(eq(migrationJournal.createdAt, reset.folderMillis));
  }
}
