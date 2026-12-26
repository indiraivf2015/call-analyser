import { count, desc, eq, gte, isNull, sql, sum } from "drizzle-orm";
import { getDb } from "@/db";
import { analyses, calls, jobs, transcripts, usageEvents } from "@/db/schema";
import { callState } from "./call-state";

export async function listCalls() {
  const rows = await getDb()
    .select({
      id: calls.id,
      externalId: calls.externalId,
      fileName: calls.fileName,
      recordedAt: calls.recordedAt,
      createdAt: calls.createdAt,
      durationSec: calls.durationSec,
      status: calls.status,
      transcript: transcripts.status,
      languages: transcripts.languages,
      analysis: analyses.status,
      score: analyses.score,
      flagged: analyses.flagged,
      analysedAt: analyses.updatedAt,
      job: jobs.status,
      jobError: jobs.error,
      jobUpdatedAt: jobs.updatedAt,
    })
    .from(calls)
    .leftJoin(transcripts, eq(transcripts.callId, calls.id))
    .leftJoin(analyses, eq(analyses.callId, calls.id))
    .leftJoin(jobs, eq(jobs.callId, calls.id))
    .orderBy(sql`coalesce(${calls.recordedAt}, ${calls.createdAt}) desc`);
  return rows.map((r) => ({ ...r, state: callState(r) }));
}

export type CallRow = Awaited<ReturnType<typeof listCalls>>[number];

const kindCost = (kind: "transcription" | "check" | "scoring") =>
  sql<number>`coalesce(sum(${usageEvents.costUsd}) filter (where ${usageEvents.kind} = ${kind}), 0)`.mapWith(Number);

/** What each call has cost so far, repeat runs included. */
export function costsByCall() {
  return getDb()
    .select({
      id: calls.id,
      externalId: calls.externalId,
      fileName: calls.fileName,
      recordedAt: calls.recordedAt,
      createdAt: calls.createdAt,
      durationSec: calls.durationSec,
      transcription: kindCost("transcription"),
      check: kindCost("check"),
      scoring: kindCost("scoring"),
      total: sql<number>`coalesce(sum(${usageEvents.costUsd}), 0)`.mapWith(Number),
      audioSec: sql<number>`sum(${usageEvents.audioSec})`.mapWith(Number),
      tokens: sql<number>`sum(${usageEvents.inputTokens} + ${usageEvents.outputTokens})`.mapWith(Number),
      lastUsed: sql<Date>`max(${usageEvents.createdAt})`.mapWith(usageEvents.createdAt),
    })
    .from(usageEvents)
    .innerJoin(calls, eq(calls.id, usageEvents.callId))
    .groupBy(calls.id)
    .orderBy(desc(sql`max(${usageEvents.createdAt})`));
}

export type CostRow = Awaited<ReturnType<typeof costsByCall>>[number];

export async function costTotals() {
  // Months follow India time.
  const monthStart = sql`date_trunc('month', now() at time zone 'Asia/Kolkata') at time zone 'Asia/Kolkata'`;
  const db = getDb();
  const [[all], [month], [unknown]] = await Promise.all([
    db.select({ usd: sum(usageEvents.costUsd).mapWith(Number) }).from(usageEvents),
    db.select({ usd: sum(usageEvents.costUsd).mapWith(Number) }).from(usageEvents).where(gte(usageEvents.createdAt, monthStart)),
    db.select({ n: count() }).from(usageEvents).where(isNull(usageEvents.costUsd)),
  ]);
  return { total: all?.usd ?? 0, month: month?.usd ?? 0, unpriced: unknown?.n ?? 0 };
}

export async function callCost(callId: string): Promise<number> {
  const [row] = await getDb().select({ usd: sum(usageEvents.costUsd).mapWith(Number) }).from(usageEvents).where(eq(usageEvents.callId, callId));
  return row?.usd ?? 0;
}
