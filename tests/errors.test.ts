import { DrizzleQueryError } from "drizzle-orm";
import { expect, it } from "vitest";
import { safeMessage } from "../src/lib/errors";

it("never exposes query values", () => {
  const e = new DrizzleQueryError("insert into t values ($1)", ["private words"], new Error("Connection terminated"));
  expect(safeMessage(e)).toBe("Database error: Connection terminated");
});
