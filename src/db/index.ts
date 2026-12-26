import { drizzle, type NodePgDatabase } from "drizzle-orm/node-postgres";
import { Pool } from "pg";
import { poolConfig } from "./config";
import * as schema from "./schema";

export type Db = NodePgDatabase<typeof schema>;

// Kept on globalThis so Next.js hot reload does not open a new pool every time.
const store = globalThis as unknown as { callAnalyserPool?: Pool };

export function getPool(): Pool {
  if (!store.callAnalyserPool) {
    const pool = new Pool(poolConfig());
    // Without a listener, a dropped idle connection would crash the process.
    pool.on("error", (e) => console.error("Idle database connection lost:", e.message));
    store.callAnalyserPool = pool;
  }
  return store.callAnalyserPool;
}

export function getDb(): Db {
  return drizzle(getPool(), { schema });
}
