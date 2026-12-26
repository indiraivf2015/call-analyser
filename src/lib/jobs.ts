import { and, eq, inArray, lt, or } from "drizzle-orm";
import { getDb } from "../db";
import { analyses, calls, jobs } from "../db/schema";
import { analyseCall } from "./analyse";
import { JOB_STALE_MS } from "./call-state";
import { safeMessage } from "./errors";
import { transcribeCall } from "./transcribe";

/** Each job already sends several requests at once, so two jobs keep within normal OpenAI limits. */
const MAX_RUNNING = 2;
const HEARTBEAT_MS = 20_000;

type Job = { callId: string; userId: string };
type Runner = { waiting: Job[]; running: Set<string>; heartbeat?: NodeJS.Timeout };

// Jobs run inside the app's own process. If it stops, they show as interrupted and can be started again.
const store = globalThis as unknown as { callAnalyserJobs?: Runner };
const runner = (store.callAnalyserJobs ??= { waiting: [], running: new Set() });

/** Returns false when the call is already being worked on. */
export async function startAnalysis(callId: string, userId: string): Promise<boolean> {
  const fresh = { status: "queued" as const, error: null, requestedBy: userId, updatedAt: new Date() };
  const rows = await getDb()
    .insert(jobs)
    .values({ callId, ...fresh })
    .onConflictDoUpdate({
      target: jobs.callId,
      set: fresh,
      setWhere: or(inArray(jobs.status, ["done", "failed"]), lt(jobs.updatedAt, new Date(Date.now() - JOB_STALE_MS))),
    })
    .returning({ id: jobs.callId });
  if (rows.length === 0) return false;
  runner.waiting.push({ callId, userId });
  runner.heartbeat ??= setInterval(beat, HEARTBEAT_MS);
  pump();
  return true;
}

function pump() {
  while (runner.running.size < MAX_RUNNING && runner.waiting.length > 0) {
    const job = runner.waiting.shift()!;
    runner.running.add(job.callId);
    void run(job).finally(() => {
      runner.running.delete(job.callId);
      pump();
    });
  }
  if (runner.running.size === 0) {
    clearInterval(runner.heartbeat);
    runner.heartbeat = undefined;
  }
}

function beat() {
  const ids = [...runner.running, ...runner.waiting.map((j) => j.callId)];
  if (ids.length === 0) return;
  getDb()
    .update(jobs)
    .set({ updatedAt: new Date() })
    .where(and(inArray(jobs.callId, ids), inArray(jobs.status, ["queued", "transcribing", "scoring"])))
    .catch((e: unknown) => console.error("Job heartbeat failed:", safeMessage(e)));
}

async function run({ callId, userId }: Job): Promise<void> {
  const db = getDb();
  const report = (status: "transcribing" | "scoring" | "done" | "failed", error: string | null = null) =>
    db.update(jobs).set({ status, error, updatedAt: new Date() }).where(eq(jobs.callId, callId));
  try {
    await report("transcribing");
    const [call] = await db.select().from(calls).where(eq(calls.id, callId));
    if (!call) throw new Error("This call no longer exists");
    const options = { userId, takeOver: true };
    await transcribeCall(db, call, options);
    await report("scoring");
    await analyseCall(db, call, options);
    const [saved] = await db.select({ status: analyses.status }).from(analyses).where(eq(analyses.callId, callId));
    if (saved?.status !== "done") throw new Error("The score was not saved. Try again.");
    await report("done");
  } catch (e) {
    console.error("Analysis failed:", safeMessage(e));
    await report("failed", safeMessage(e).slice(0, 500)).catch(() => {});
  }
}
