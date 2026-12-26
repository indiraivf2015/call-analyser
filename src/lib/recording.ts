import { execFile } from "node:child_process";
import { createHash } from "node:crypto";
import { createReadStream } from "node:fs";
import { stat } from "node:fs/promises";
import path from "node:path";
import { pipeline } from "node:stream/promises";
import { promisify } from "node:util";
import type { NewCall } from "../db/schema";

const run = promisify(execFile);
// Only real audio containers. Playlist formats could make ffprobe open other files.
const FORMATS = "mp3,wav,mov";
const NAME = /^([A-Za-z0-9]+)_(\d{4}-\d{2}-\d{2})_(\d{2})-(\d{2})-(\d{2})-/;

/** Filename times are treated as UTC: read as IST, the calls would start at 2:38 am. */
export function parseFileName(fileName: string): { externalId: string | null; recordedAt: Date | null } {
  const m = NAME.exec(fileName);
  if (!m) return { externalId: null, recordedAt: null };
  const iso = `${m[2]}T${m[3]}:${m[4]}:${m[5]}.000Z`;
  const date = new Date(iso);
  const valid = !Number.isNaN(date.getTime()) && date.toISOString() === iso;
  return { externalId: m[1]!, recordedAt: valid ? date : null };
}

export type Probe =
  | { ok: true; durationSec: number; sampleRate: number; channels: number }
  | { ok: false; reason: string };

export function interpretProbe(stdout: string, stderr: string): Probe {
  let json: { streams?: Array<Record<string, unknown>>; format?: { duration?: string } };
  try {
    json = JSON.parse(stdout || "{}");
  } catch {
    return { ok: false, reason: "ffprobe returned unreadable output" };
  }
  const audio = json.streams?.find((s) => s.codec_type === "audio");
  const durationSec = Number(json.format?.duration);
  const sampleRate = Number(audio?.sample_rate);
  const channels = Number(audio?.channels);
  if (!audio || !(durationSec > 0) || !(sampleRate > 0) || !(channels > 0)) {
    return { ok: false, reason: "Not readable as audio; possibly encrypted or corrupted" };
  }
  // ffprobe can guess a format for random bytes, so errors count even when it reports numbers.
  if (stderr.trim()) {
    return { ok: false, reason: `Damaged audio: ${stderr.trim().split(/\r?\n/)[0]!.replace(/^\[.*?\]\s*/, "")}` };
  }
  return { ok: true, durationSec, sampleRate, channels };
}

export async function probe(file: string): Promise<Probe> {
  try {
    const { stdout, stderr } = await run(
      "ffprobe",
      ["-v", "error", "-format_whitelist", FORMATS, "-of", "json", "-show_format", "-show_streams", file],
      { timeout: 30_000, windowsHide: true },
    );
    return interpretProbe(stdout, stderr);
  } catch (e) {
    const err = e as NodeJS.ErrnoException & { killed?: boolean };
    // Problems with the tool, not the file: stop rather than mark good calls invalid.
    if (typeof err.code === "string") throw new Error(`Could not run ffprobe (${err.code}). Is ffmpeg installed?`);
    if (err.killed) throw new Error(`ffprobe timed out on ${path.basename(file)}`);
    return { ok: false, reason: "Not readable as audio; possibly encrypted or corrupted" };
  }
}

export async function hashFile(file: string): Promise<string> {
  const hash = createHash("sha256");
  await pipeline(createReadStream(file), hash);
  return hash.digest("hex");
}

/** Everything about a recording except where it is stored. */
export type Described = Omit<NewCall, "filePath">;

export async function describeRecording(
  file: string,
  fileName = path.basename(file),
): Promise<Described> {
  const [info, sha256, result] = await Promise.all([stat(file), hashFile(file), probe(file)]);
  return {
    ...parseFileName(fileName),
    fileName,
    sha256,
    sizeBytes: info.size,
    ...(result.ok
      ? { status: "ready" as const, durationSec: result.durationSec, sampleRate: result.sampleRate, channels: result.channels }
      : { status: "invalid" as const, invalidReason: result.reason }),
  };
}
