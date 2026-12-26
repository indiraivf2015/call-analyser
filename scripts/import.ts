import "dotenv/config";
import path from "node:path";
import { getDb, getPool } from "../src/db";
import { safeMessage } from "../src/lib/errors";
import { describeAll, findRecordings, storeRecordings } from "../src/lib/import";

// Usage: npm run import -- [folder] [--dry-run]
const args = process.argv.slice(2);
const dryRun = args.includes("--dry-run");
const dir = path.resolve(args.find((a) => !a.startsWith("--")) ?? "CallRecordings");

async function main() {
  // Fail on a bad connection before spending time reading files.
  if (!dryRun) await getPool().query("select 1");
  const files = await findRecordings(dir);
  const rows = await describeAll(files);
  const invalid = rows.filter((r) => r.status === "invalid");
  const seconds = rows.reduce((sum, r) => sum + (r.durationSec ?? 0), 0);

  console.log(`Found ${rows.length} recordings: ${rows.length - invalid.length} ready, ${invalid.length} invalid`);
  console.log(`Ready audio: ${(seconds / 3600).toFixed(1)} hours`);
  for (const r of invalid) console.log(`  invalid: ${r.fileName} (${r.invalidReason})`);

  if (dryRun) return console.log("Dry run: nothing saved.");
  const { added, moved, skipped } = await storeRecordings(getDb(), dir, rows);
  console.log(`Saved ${added} new, copied ${moved} earlier ones to S3, skipped ${skipped} already in S3.`);
}

main()
  .catch((e) => {
    console.error("Import failed:", safeMessage(e));
    process.exitCode = 1;
  })
  .finally(async () => {
    if (!dryRun) await getPool().end().catch(() => {});
  });
