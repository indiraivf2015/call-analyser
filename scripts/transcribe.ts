import "dotenv/config";
import { and, asc, eq, isNull, ne, or } from "drizzle-orm";
import { getDb, getPool } from "../src/db";
import { calls, transcripts } from "../src/db/schema";
import { safeMessage } from "../src/lib/errors";
import { costOf } from "../src/lib/prices";
import { SPEECH_MODEL, transcribeCall } from "../src/lib/transcribe";

// Usage: npm run transcribe -- <number of calls>, or the endings of specific call IDs
// Sends audio to OpenAI and costs money, so the number is required.
// Prints counts only, never transcript text.
const args = process.argv.slice(2);
const count = args.length === 1 ? Number(args[0]) : NaN;

async function main() {
  const byId = args.length > 0 && args.every((a) => /^(?!\d+$)[A-Z0-9]{5,}$/.test(a));
  if (!byId && !(Number.isInteger(count) && count > 0)) throw new Error("Say how many calls, e.g. npm run transcribe -- 5");
  const db = getDb();
  const waiting = await db
    .select({ call: calls })
    .from(calls)
    .leftJoin(transcripts, eq(transcripts.callId, calls.id))
    .where(and(eq(calls.status, "ready"), or(isNull(transcripts.callId), eq(transcripts.status, "failed"), ne(transcripts.model, SPEECH_MODEL))))
    .orderBy(asc(calls.recordedAt));
  // Spread the picks over the day, so a small sample covers different agents and callers.
  const n = Math.min(count, waiting.length);
  const picked = byId
    ? waiting.map((w) => w.call).filter((c) => args.some((a) => c.externalId?.endsWith(a)))
    : Array.from({ length: n }, (_, i) => waiting[Math.floor(((i + 0.5) * waiting.length) / n)]!.call);

  let sent = 0;
  for (const call of picked) {
    const name = call.externalId?.slice(-5) ?? call.fileName;
    const began = Date.now();
    try {
      const r = await transcribeCall(db, call);
      if (!r) {
        console.log(`${name}: skipped, already done or in progress`);
        continue;
      }
      sent += r.sentSec;
      const byLanguage: Record<string, number> = {};
      for (const s of r.segments) byLanguage[s.language] = (byLanguage[s.language] ?? 0) + 1;
      console.log(
        `${name}: ${((call.durationSec ?? 0) / 60).toFixed(1)} min call, ${(r.sentSec / 60).toFixed(1)} min sent, ` +
          `${r.segments.length} lines (left ${r.segments.filter((s) => s.channel === 0).length}, right ${r.segments.filter((s) => s.channel === 1).length}), ` +
          `${r.segments.filter((s) => s.uncertain).length} uncertain, ` +
          `agent: ${r.agentChannel === null ? "unclear" : r.agentChannel === 0 ? "left" : "right"}, readability ${r.readability ?? "-"}/5, ` +
          `spoken: ${r.languages.join("+") || "-"}, detected: ${JSON.stringify(byLanguage)}, ${Math.round((Date.now() - began) / 1000)} s` +
          (r.reviewError ? `, review failed: ${r.reviewError}` : ""),
      );
    } catch (e) {
      console.error(`${name}: failed: ${safeMessage(e)}`);
      process.exitCode = 1;
    }
  }
  console.log(`Sent ${(sent / 60).toFixed(1)} minutes, about $${(costOf({ model: SPEECH_MODEL, audioSec: sent }) ?? 0).toFixed(2)}, plus the GPT check.`);
}

main()
  .catch((e) => {
    console.error("Transcription failed:", safeMessage(e));
    process.exitCode = 1;
  })
  .finally(() => getPool().end().catch(() => {}));
