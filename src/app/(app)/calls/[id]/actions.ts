"use server";

import { eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { CRITICAL_FAILURES, type CriticalFailureId } from "@/lib/rubric";
import { decide, outcomeOf } from "@/lib/critical";
import { actionUser } from "@/lib/auth";
import { getDb } from "@/db";
import { analyses, jobs, transcripts } from "@/db/schema";
import { JOB_STALE_MS } from "@/lib/call-state";
import { startAnalysis } from "@/lib/jobs";

/** Saves the agent side. When that makes the score wrong, or was all that was missing, scoring starts by itself. */
export async function setAgentChannel(callId: string, channel: number): Promise<{ error?: string }> {
  const user = await actionUser("auditor");
  const id = z.uuid().parse(callId);
  const agentChannel = z.union([z.literal(0), z.literal(1)]).parse(channel);
  const [job] = await getDb().select().from(jobs).where(eq(jobs.callId, id));
  if (job && !["done", "failed"].includes(job.status) && Date.now() - job.updatedAt.getTime() < JOB_STALE_MS) {
    return { error: "This call is being analysed. Wait until it finishes." };
  }
  const scoreAgain = await getDb().transaction(async (tx) => {
    const [before] = await tx.select().from(transcripts).where(eq(transcripts.callId, id)).for("update");
    if (before?.status !== "done") return false;
    await tx.update(transcripts).set({ agentChannel, agentConfirmed: true }).where(eq(transcripts.callId, id));
    if (before.agentChannel === agentChannel) return false;
    // Swapping sides means the wrong person was scored.
    const [old] = await tx.delete(analyses).where(eq(analyses.callId, id)).returning({ status: analyses.status });
    return before.agentChannel === null || old?.status === "done";
  });
  if (scoreAgain) await startAnalysis(id, user.id);
  revalidatePath("/", "layout");
  return {};
}

export async function decideCritical(callId: string, type: CriticalFailureId, decision: "confirmed" | "dismissed") {
  const user = await actionUser("auditor");
  const id = z.uuid().parse(callId);
  const failure = z.enum(Object.keys(CRITICAL_FAILURES) as [CriticalFailureId, ...CriticalFailureId[]]).parse(type);
  const verdict = z.enum(["confirmed", "dismissed"]).parse(decision);
  await getDb().transaction(async (tx) => {
    const [row] = await tx.select().from(analyses).where(eq(analyses.callId, id)).for("update");
    if (row?.status !== "done" || !row.result) return;
    const result = decide(row.result, failure, verdict, user.name);
    await tx.update(analyses).set({ ...outcomeOf(result), result }).where(eq(analyses.callId, id));
  });
  revalidatePath(`/calls/${id}`);
}
