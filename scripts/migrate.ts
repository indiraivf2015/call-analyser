import "dotenv/config";
import { drizzle } from "drizzle-orm/node-postgres";
import { migrate } from "drizzle-orm/node-postgres/migrator";
import { Pool } from "pg";
import { poolConfig } from "../src/db/config";
import { safeMessage } from "../src/lib/errors";

async function main() {
  const pool = new Pool(poolConfig());
  try {
    await migrate(drizzle(pool), { migrationsFolder: "./drizzle" });
    console.log("Migrations applied.");
  } finally {
    await pool.end();
  }
}

main().catch((e) => {
  console.error("Migration failed:", safeMessage(e));
  process.exitCode = 1;
});
