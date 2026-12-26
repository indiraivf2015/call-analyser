import { readdir } from "node:fs/promises";
import path from "node:path";
import { eq } from "drizzle-orm";
import type { Db } from "../db";
import { calls, type NewCall } from "../db/schema";
import { audioExtension } from "./audio-files";
import { mapLimit } from "./map-limit";
import { describeRecording, type Described } from "./recording";
import { isInS3, putRecording, S3_FOLDER } from "./storage";

const CONCURRENCY = 4;

export async function findRecordings(dir: string): Promise<string[]> {
  const entries = await readdir(dir, { recursive: true, withFileTypes: true });
  return entries
    .filter((e) => e.isFile() && audioExtension(e.name) !== null)
    .map((e) => path.join(e.parentPath, e.name))
    .sort();
}

export type Found = Described & { file: string };

export const describeAll = (files: string[]): Promise<Found[]> =>
  mapLimit(files, CONCURRENCY, async (file) => ({ ...(await describeRecording(file)), file }));

/** Inserts new recordings and skips any whose content is already stored. */
export async function saveCalls(db: Db, rows: NewCall[]): Promise<number> {
  if (rows.length === 0) return 0;
  const inserted = await db
    .insert(calls)
    .values(rows)
    .onConflictDoNothing({ target: calls.sha256 })
    .returning({ id: calls.id });
  return inserted.length;
}

/** Copies recordings to S3 and saves them. Calls saved earlier with a local path are switched to S3. */
export async function storeRecordings(db: Db, dir: string, found: Found[]) {
  const saved = await db.select({ id: calls.id, sha256: calls.sha256, filePath: calls.filePath }).from(calls);
  const known = new Map(saved.map((c) => [c.sha256, c]));
  const counts = { added: 0, moved: 0, skipped: 0 };
  await mapLimit(found, CONCURRENCY, async ({ file, ...row }) => {
    const call = known.get(row.sha256);
    if (call && isInS3(call.filePath)) return void counts.skipped++;
    const filePath = S3_FOLDER + path.relative(dir, file).split(path.sep).join("/");
    await putRecording(file, filePath, row.sha256);
    if (call) {
      await db.update(calls).set({ filePath }).where(eq(calls.id, call.id));
      counts.moved++;
    } else if ((await saveCalls(db, [{ ...row, filePath }])) === 1) counts.added++;
    else counts.skipped++;
  });
  return counts;
}
