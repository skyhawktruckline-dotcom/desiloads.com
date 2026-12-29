import path from "node:path";
import { migrate } from "drizzle-orm/mysql2/migrator";
import { closeDb, getDb } from "./queries/connection";
import { formatDbError } from "./lib/dbErrors";
import { withTransientDbRetry } from "./lib/dbRetry";
import { log } from "./lib/logger";
import { reconcileProductionMigrationBaseline } from "./migrationBaseline";

try {
  await withTransientDbRetry(async () => {
    const migrationsFolder = path.resolve("db/migrations");
    await reconcileProductionMigrationBaseline(migrationsFolder);
    await migrate(getDb(), {
      migrationsFolder,
    });
  }, {
    reset: closeDb,
    onRetry: ({ attempt, delayMs, error }) => {
      log.warn("Database migration attempt failed; retrying", {
        attempt,
        delayMs,
        ...error,
      });
    },
  });
  log.info("Database migrations applied");
  process.exit(0);
} catch (error) {
  log.error("Database migration failed", {
    ...formatDbError(error),
    stack: error instanceof Error ? error.stack : undefined,
  });
  process.exit(1);
}
