import { readFileSync } from "node:fs";
import path from "node:path";
import { checkServerIdentity } from "node:tls";
import type { PoolConfig } from "pg";
import { readDbEnv, type DbEnv } from "../lib/env";

export function poolConfig(env: DbEnv = readDbEnv()): PoolConfig {
  return {
    host: env.DB_HOST,
    port: env.DB_PORT,
    user: env.DB_USERNAME,
    password: env.DB_PASSWORD,
    database: env.DB_DATABASE,
    connectionTimeoutMillis: 10_000,
    max: 5,
    ssl:
      env.DB_SSL === "false"
        ? false
        : {
            ca: readFileSync(path.join(process.cwd(), "certs", "rds-global-bundle.pem"), "utf8"),
            // Explicit, so NODE_TLS_REJECT_UNAUTHORIZED=0 on a machine cannot turn it off.
            rejectUnauthorized: true,
            // The tunnel makes the host "localhost", so check against the real RDS name.
            checkServerIdentity: (host, cert) =>
              checkServerIdentity(env.DB_SSL_HOST || host, cert),
          },
  };
}
