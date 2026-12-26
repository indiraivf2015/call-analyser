import "dotenv/config";
import { and, asc, eq, isNull, ne, or } from "drizzle-orm";
import { getDb, getPool } from "../src/db";
import { analyses, calls, transcripts } from "../src/db/schema";
import { ANALYSIS_VERSION, analyseCall, scoreCall } from "../src/lib/analyse";
import { outcomeOf } from "../src/lib/critical";
import { safeMessage } from "../src/lib/errors";
import { CRITERIA } from "../src/lib/rubric";

// Usage: npm run analyse               scores every transcribed call not yet scored with this version
//        npm run analyse -- --repeat   scores finished calls again without saving, to see how steady scores are
// Prints numbers only, never call content.
const repeat = process.argv.includes("--repeat");

async function main() {
  const db = getDb();
  const rows = await db
    .select({ call: calls, saved: analyses.score })
    .from(calls)
    .innerJoin(transcripts, eq(transcripts.callId, calls.id))
    .leftJoin(analyses, eq(analyses.callId, calls.id))
    .where(
      and(
        eq(transcripts.status, "done"),
        repeat
          ? eq(analyses.status, "done")
          : or(isNull(analyses.callId), eq(analyses.status, "failed"), ne(analyses.version, ANALYSIS_VERSION)),
      ),
    )
    .orderBy(asc(calls.recordedAt));
  console.log(`${rows.length} calls, version ${ANALYSIS_VERSION}`);

  await Promise.all(
    rows.map(async ({ call, saved }) => {
      const name = call.externalId?.slice(-5) ?? call.fileName;
      try {
        const r = await (repeat ? scoreCall(db, call) : analyseCall(db, call));
        if (!r) return console.log(`${name}: skipped, already done or in progress`);
        const { result: a } = r;
        const quotes = [...Object.values(a.criteria), ...a.queries, ...a.strengths, ...a.weaknesses, ...a.criticalFailures]
          .reduce((sum, x) => sum + x.evidence.length, 0);
        const m = a.metrics;
        console.log(
          `${name}: score ${outcomeOf(a).score}${repeat ? ` (saved ${saved})` : ""}, ` +
            CRITERIA.map((c) => `${c.id} ${a.criteria[c.id].rating ?? "n/a"}`).join(" ") +
            ` | passes ${a.passScores.join("/")} | critical: ${a.criticalFailures.map((f) => `${f.type} (${f.reportedBy}/${a.passScores.length}, ${f.decision})`).join(",") || "none"}` +
            ` | queries ${a.queries.map((q) => q.outcome).join(",")}` +
            ` | +${a.strengths.length} -${a.weaknesses.length} rec ${a.recommendations.length}` +
            ` | quotes ${quotes} ok, ${a.rejectedQuotes} rejected` +
            ` | agent talk ${Math.round((m.agentTalkShare ?? 0) * 100)}%, over ${m.agentInterruptions}, reply ${m.agentResponseSec?.toFixed(1)}s, silences ${m.longSilences} (max ${Math.round(m.longestSilenceSec)}s)` +
            ` | tokens ${r.inputTokens}/${r.outputTokens}`,
        );
      } catch (e) {
        console.error(`${name}: failed: ${safeMessage(e)}`);
        process.exitCode = 1;
      }
    }),
  );
}

main()
  .catch((e) => {
    console.error("Analysis failed:", safeMessage(e));
    process.exitCode = 1;
  })
  .finally(() => getPool().end().catch(() => {}));
