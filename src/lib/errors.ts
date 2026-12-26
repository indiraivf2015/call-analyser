import { DrizzleQueryError } from "drizzle-orm";

/** Message that is safe to log or store. Drizzle's own includes query values, which can be transcript text. */
export function safeMessage(e: unknown): string {
  if (e instanceof DrizzleQueryError) {
    return `Database error: ${e.cause ? describe(e.cause) : "query failed"}`;
  }
  return describe(e);
}

function describe(e: unknown): string {
  if (!(e instanceof Error)) return "Unknown error";
  // Node leaves the message empty when every address of a host refuses the connection.
  const code = (e as { code?: string }).code;
  if (code === "ECONNREFUSED") return "Connection refused. Is the database tunnel running?";
  return e.message || code || e.name;
}
