import "dotenv/config";
import { Pool } from "pg";
import { poolConfig } from "../src/db/config";
import { safeMessage } from "../src/lib/errors";

// Read-only: shows what is in the database and whether we may create tables.
async function main() {
  const pool = new Pool(poolConfig());
  try {
    const who = await pool.query(
      `select current_database() as database, current_user as "user", current_setting('server_version') as version,
              has_database_privilege(current_database(), 'CREATE') as can_create_schema,
              has_schema_privilege('public', 'CREATE') as can_create_table`,
    );
    const tables = await pool.query(
      `select schemaname || '.' || tablename as name from pg_tables
       where schemaname not in ('pg_catalog', 'information_schema') order by 1`,
    );
    console.log(who.rows[0]);
    console.log("Tables:", tables.rows.map((r) => r.name).join(", ") || "none");
  } finally {
    await pool.end();
  }
}

main().catch((e) => {
  console.error("Database check failed:", safeMessage(e));
  process.exitCode = 1;
});
