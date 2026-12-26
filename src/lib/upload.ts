import { createWriteStream } from "node:fs";
import path from "node:path";
import { Readable, Transform } from "node:stream";
import { pipeline } from "node:stream/promises";
import { eq } from "drizzle-orm";
import type { Db } from "../db";
import { calls } from "../db/schema";
import { audioExtension, MAX_UPLOAD_BYTES, MAX_UPLOAD_MB, type UploadResult } from "./audio-files";
import { isLocalHost, isPublicHost } from "./local";
import { saveCalls } from "./import";
import { describeRecording } from "./recording";
import { putRecording, UPLOAD_FOLDER, withTempFolder } from "./storage";

class TooLargeError extends Error {}

/** Keeps only the last path segment and drops control characters. Used for display, never as a path. */
export function cleanFileName(name: string): string {
  const base = name.split(/[\\/]/).pop() ?? "";
  return base.replace(/[\u0000-\u001f\u007f]/g, "").trim().slice(-255).toWellFormed();
}

/**
 * Any website open in the browser could try to post here.
 * Accept only requests made by our own page, on this machine or on our own domain over HTTPS.
 */
export function isOwnRequest(headers: Headers): boolean {
  const host = headers.get("host") ?? "";
  if (isPublicHost(host)) return headers.get("origin") === `https://${host}`;
  if (!isLocalHost(host)) return false;
  return headers.get("origin") === `http://${host}`;
}

function limitBytes(max: number): Transform {
  let total = 0;
  return new Transform({
    transform(chunk: Buffer, _encoding, done) {
      total += chunk.length;
      if (total > max) done(new TooLargeError());
      else done(null, chunk);
    },
  });
}

export async function saveUpload(
  db: Db,
  input: { name: string; body: Readable; maxBytes?: number },
): Promise<UploadResult> {
  const fileName = cleanFileName(input.name);
  const ext = audioExtension(fileName);
  if (!ext) return { status: "rejected", reason: "Only MP3, WAV and M4A files are supported" };

  try {
    return await withTempFolder(async (dir) => {
      const file = path.join(dir, `upload${ext}`);
      await pipeline(input.body, limitBytes(input.maxBytes ?? MAX_UPLOAD_BYTES), createWriteStream(file));
      const row = await describeRecording(file, fileName);
      if (row.status === "invalid") {
        return { status: "unreadable", reason: row.invalidReason ?? "Not readable as audio" };
      }
      // Checked before sending, because the app is not allowed to delete from the bucket.
      const [known] = await db.select({ id: calls.id }).from(calls).where(eq(calls.sha256, row.sha256));
      if (known) return { status: "duplicate" };

      // The hash keeps two different files with the same name apart, and makes a retry reuse the same key.
      const filePath = `${UPLOAD_FOLDER}${row.sha256.slice(0, 12)}-${fileName}`;
      await putRecording(file, filePath, row.sha256);
      const added = (await saveCalls(db, [{ ...row, filePath }])) === 1;
      return added ? { status: "added", mono: row.channels === 1 } : { status: "duplicate" };
    });
  } catch (e) {
    if (e instanceof TooLargeError) return { status: "rejected", reason: `Larger than ${MAX_UPLOAD_MB} MB` };
    throw e;
  }
}
