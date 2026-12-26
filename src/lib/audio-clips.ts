import { spawn } from "node:child_process";

export const SAMPLE_RATE = 16_000;
const FRAME = 480; // 30 ms
const FRAME_SEC = FRAME / SAMPLE_RATE;
const MIN_SPEECH_DB = -45;
const MAX_SPEECH_DB = -25;
/** How far speech must stand out from the call's own background noise. */
const ABOVE_NOISE_DB = 10;
const JOIN_GAP_SEC = 0.5;
const MIN_SPEECH_SEC = 0.15;
const PAD_SEC = 0.2;
/** A shorter pause keeps one line going. A longer one starts a new line, as the other person may have spoken. */
const SAME_LINE_GAP_SEC = 1.5;
export const MAX_CLIP_SEC = 28;

export type Region = { start: number; end: number };

/** Decodes to 16 kHz PCM, one array per channel. */
export async function decodeChannels(file: string, channels: number): Promise<Int16Array[]> {
  const count = Math.min(channels, 2);
  const child = spawn(
    "ffmpeg",
    ["-v", "error", "-i", file, "-f", "s16le", "-ar", String(SAMPLE_RATE), "-ac", String(count), "-"],
    { windowsHide: true, stdio: ["ignore", "pipe", "pipe"] },
  );
  const parts: Buffer[] = [];
  let stderr = "";
  child.stdout.on("data", (b: Buffer) => parts.push(b));
  child.stderr.on("data", (b: Buffer) => (stderr += b));
  const code = await new Promise<number | null>((resolve, reject) => {
    child.on("error", reject);
    child.on("close", resolve);
  });
  if (code !== 0) throw new Error(`ffmpeg could not decode the audio: ${stderr.trim().split("\n")[0]}`);

  const raw = Buffer.concat(parts);
  const frames = Math.floor(raw.length / 2 / count);
  const out = Array.from({ length: count }, () => new Int16Array(frames));
  for (let i = 0; i < frames; i++) {
    for (let c = 0; c < count; c++) out[c]![i] = raw.readInt16LE((i * count + c) * 2);
  }
  return out;
}

export function frameLevels(pcm: Int16Array): Float32Array {
  const levels = new Float32Array(Math.floor(pcm.length / FRAME));
  for (let f = 0; f < levels.length; f++) {
    let sum = 0;
    for (let i = f * FRAME; i < (f + 1) * FRAME; i++) sum += pcm[i]! ** 2;
    levels[f] = 20 * Math.log10(Math.sqrt(sum / FRAME) / 32768 + 1e-6);
  }
  return levels;
}

/** Some lines carry a constant hum louder than quiet speech on others, so the cut-off follows the noise floor. */
export function speechThreshold(levels: Float32Array): number {
  const sorted = Float32Array.from(levels).sort();
  const noise = sorted[Math.floor(sorted.length * 0.1)] ?? -120;
  return Math.min(MAX_SPEECH_DB, Math.max(MIN_SPEECH_DB, noise + ABOVE_NOISE_DB));
}

export function findSpeech(levels: Float32Array): Region[] {
  const total = levels.length * FRAME_SEC;
  const threshold = speechThreshold(levels);
  const raw: Region[] = [];
  for (let f = 0; f < levels.length; f++) {
    if (levels[f]! <= threshold) continue;
    const start = f * FRAME_SEC;
    const last = raw.at(-1);
    if (last && start - last.end < JOIN_GAP_SEC) last.end = start + FRAME_SEC;
    else raw.push({ start, end: start + FRAME_SEC });
  }
  // JOIN_GAP_SEC exceeds twice PAD_SEC, so padded regions cannot overlap.
  return raw
    .filter((r) => r.end - r.start >= MIN_SPEECH_SEC)
    .map((r) => ({ start: Math.max(0, r.start - PAD_SEC), end: Math.min(total, r.end + PAD_SEC) }))
    .flatMap((r) => splitLong(r, levels));
}

/** Cuts long speech at its quietest moment so words are not chopped in half. */
function splitLong(region: Region, levels: Float32Array): Region[] {
  const out: Region[] = [];
  let start = region.start;
  while (region.end - start > MAX_CLIP_SEC) {
    const from = Math.ceil((start + MAX_CLIP_SEC * 0.6) / FRAME_SEC);
    const to = Math.min(levels.length, Math.floor((start + MAX_CLIP_SEC) / FRAME_SEC));
    let quietest = from;
    for (let f = from; f < to; f++) if (levels[f]! < levels[quietest]!) quietest = f;
    const cut = quietest * FRAME_SEC;
    out.push({ start, end: cut });
    start = cut;
  }
  out.push({ start, end: region.end });
  return out;
}

/** Removes the safety margin added for transcription, for measuring who spoke when. */
export function withoutPadding(regions: Region[]): Region[] {
  return regions.map((r) => ({ start: r.start + PAD_SEC, end: r.end - PAD_SEC })).filter((r) => r.end > r.start);
}

/** Joins speech separated by short pauses into clips. Each clip becomes one transcript line. */
export function toClips(regions: Region[]): Region[] {
  const clips: Region[] = [];
  for (const r of regions) {
    const last = clips.at(-1);
    if (last && r.start - last.end < SAME_LINE_GAP_SEC && r.end - last.start <= MAX_CLIP_SEC) last.end = r.end;
    else clips.push({ ...r });
  }
  return clips;
}

export function clipToWav(pcm: Int16Array, clip: Region): Buffer {
  const from = Math.round(clip.start * SAMPLE_RATE);
  const samples = Math.min(pcm.length, Math.round(clip.end * SAMPLE_RATE)) - from;
  const wav = Buffer.alloc(44 + samples * 2);
  wav.write("RIFF", 0);
  wav.writeUInt32LE(36 + samples * 2, 4);
  wav.write("WAVEfmt ", 8);
  wav.writeUInt32LE(16, 16);
  wav.writeUInt16LE(1, 20); // PCM
  wav.writeUInt16LE(1, 22); // mono
  wav.writeUInt32LE(SAMPLE_RATE, 24);
  wav.writeUInt32LE(SAMPLE_RATE * 2, 28);
  wav.writeUInt16LE(2, 32);
  wav.writeUInt16LE(16, 34);
  wav.write("data", 36);
  wav.writeUInt32LE(samples * 2, 40);
  for (let i = 0; i < samples; i++) wav.writeInt16LE(pcm[from + i]!, 44 + i * 2);
  return wav;
}
