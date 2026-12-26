import { asc, eq } from "drizzle-orm";
import { ArrowLeft, Loader2 } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import type { ReactNode } from "react";
import { z } from "zod";
import { AgentSide } from "@/components/agent-side";
import { AnalyseButton } from "@/components/analyse-button";
import { AutoRefresh } from "@/components/auto-refresh";
import { CallAnalysis } from "@/components/call-analysis";
import { CallPlayer } from "@/components/call-player";
import { CallTranscript } from "@/components/call-transcript";
import { StateBadge } from "@/components/state-badge";
import { getDb } from "@/db";
import { analyses, calls, jobs, transcripts, transcriptSegments } from "@/db/schema";
import { pageUser } from "@/lib/auth";
import { ACTIVE, callState } from "@/lib/call-state";
import { formatDuration, formatInr, formatIst, formatUsd, shortId } from "@/lib/format";
import { callCost } from "@/lib/queries";
import { hasRole } from "@/lib/roles";

export const metadata: Metadata = { title: "Call" };

const PROGRESS = {
  queued: "Waiting for another call to finish",
  transcribing: "Writing down what was said. This usually takes under a minute.",
  scoring: "Three AI checks are scoring the call. This usually takes about a minute.",
};

export default async function CallPage({ params }: { params: Promise<{ id: string }> }) {
  const user = await pageUser();
  const id = z.uuid().safeParse((await params).id);
  if (!id.success) notFound();
  const db = getDb();
  const [[row], lines, cost] = await Promise.all([
    db
      .select()
      .from(calls)
      .leftJoin(transcripts, eq(transcripts.callId, calls.id))
      .leftJoin(analyses, eq(analyses.callId, calls.id))
      .leftJoin(jobs, eq(jobs.callId, calls.id))
      .where(eq(calls.id, id.data)),
    db
      .select()
      .from(transcriptSegments)
      .where(eq(transcriptSegments.callId, id.data))
      .orderBy(asc(transcriptSegments.startSec), asc(transcriptSegments.id)),
    user.role === "admin" ? callCost(id.data) : 0,
  ]);
  if (!row) notFound();
  const { calls: call, transcripts: transcript, analyses: analysis, jobs: job } = row;
  const state = callState({
    status: call.status,
    transcript: transcript?.status ?? null,
    analysis: analysis?.status ?? null,
    flagged: analysis?.flagged ?? null,
    job: job?.status ?? null,
    jobUpdatedAt: job?.updatedAt ?? null,
  });
  const running = state === "queued" || state === "transcribing" || state === "scoring";
  const canEdit = hasRole(user.role, "auditor");
  const stereo = call.channels === 2;
  const error = job?.status === "failed" ? job.error : (analysis?.error ?? transcript?.error);
  const analysed = analysis?.status === "done" && analysis.result && !running;

  const sideMissing = stereo && transcript?.status === "done" && transcript.agentChannel === null && lines.length > 0;

  let panel: ReactNode = null;
  if (running) {
    panel = (
      <div className="card flex flex-col items-center px-6 py-16 text-center" role="status">
        <Loader2 className="size-8 animate-spin text-brand" aria-hidden />
        <h2 className="mt-4 text-lg font-semibold">Analysing this call</h2>
        <p className="mt-1 max-w-sm text-sm text-muted">{PROGRESS[state]} You can leave this page.</p>
      </div>
    );
  } else if (!analysed && sideMissing) {
    panel = (
      <div className="card flex flex-col items-center px-6 py-16 text-center">
        <h2 className="text-lg font-semibold">Which side is the agent?</h2>
        <p className="mt-1 max-w-md text-sm text-muted">
          {canEdit
            ? "AI could not tell the agent from the customer. Listen for a moment, then pick Left or Right above the transcript. The analysis finishes by itself."
            : "AI could not tell the agent from the customer. An auditor needs to choose."}
        </p>
      </div>
    );
  } else if (!analysed && state !== "unreadable") {
    panel = (
      <div className="card flex flex-col items-center px-6 py-16 text-center">
        <h2 className="text-lg font-semibold">
          {state === "failed" ? "The analysis failed" : state === "interrupted" ? "The analysis was interrupted" : "Not analysed yet"}
        </h2>
        <p className="mb-5 mt-1 max-w-md text-sm text-muted">
          {state === "failed" && error
            ? error
            : state === "interrupted"
              ? "The app was stopped while it was working. Start it again to finish."
              : state === "transcribed"
                ? "The transcript is already done, so you only pay for the score and coaching points."
                : "One click gives you the transcript, score and coaching points. The audio is sent to OpenAI."}
        </p>
        {canEdit ? (
          <AnalyseButton
            large
            callId={call.id}
            durationSec={call.durationSec ?? 0}
            transcribed={transcript?.status === "done"}
            retry={state === "failed" || state === "interrupted"}
          />
        ) : (
          <p className="text-sm">An auditor can start this.</p>
        )}
      </div>
    );
  }

  return (
    <>
      <AutoRefresh active={ACTIVE.includes(state)} />
      <Link href="/calls" className="inline-flex items-center gap-1.5 text-sm text-brand hover:underline">
        <ArrowLeft className="size-4" aria-hidden /> All calls
      </Link>
      <header className="mb-6 mt-3">
        <div className="flex flex-wrap items-center gap-3">
          <h1 className="break-all text-2xl font-semibold tracking-tight">{call.externalId ? `Call ${shortId(call)}` : call.fileName}</h1>
          <StateBadge state={state} />
        </div>
        <p className="mt-1 text-sm text-muted">
          {[
            call.recordedAt ? formatIst(call.recordedAt) : `Added ${formatIst(call.createdAt)}`,
            formatDuration(call.durationSec),
            transcript?.languages.join(", "),
            transcript?.readability && `Transcript quality ${transcript.readability}/5`,
            cost > 0 && `Cost ${formatInr(cost)} (${formatUsd(cost)})`,
          ]
            .filter(Boolean)
            .join("  ·  ")}
        </p>
        {call.externalId && <p className="mt-1 break-all text-xs text-muted">{call.externalId}</p>}
      </header>

      {state === "unreadable" ? (
        <div className="card px-6 py-16 text-center">
          <h2 className="text-lg font-semibold">This recording cannot be read</h2>
          <p className="mt-1 text-sm text-muted">{call.invalidReason}. Export it again from the phone system, then upload it.</p>
        </div>
      ) : (
        <CallPlayer audioUrl={`/api/calls/${call.id}/audio`}>
          <div className={lines.length > 0 ? "grid items-start gap-4 xl:grid-cols-[minmax(0,1fr)_400px]" : ""}>
            <div className="min-w-0">
              {analysed ? (
                <CallAnalysis callId={call.id} score={analysis.score} result={analysis.result!} readability={transcript?.readability ?? null} canDecide={canEdit} />
              ) : (
                panel
              )}
            </div>
            {lines.length > 0 && (
              <section className="card flex min-w-0 flex-col xl:sticky xl:top-6 xl:h-[calc(100vh-8.5rem)]">
                <div className="border-b border-line px-4 py-3">
                  <h2 className="font-semibold">Transcript</h2>
                  {stereo && transcript?.status === "done" && (
                    <AgentSide
                      callId={call.id}
                      channel={transcript.agentChannel}
                      confirmed={transcript.agentConfirmed}
                      scored={Boolean(analysed)}
                      disabled={!canEdit || running}
                    />
                  )}
                </div>
                <CallTranscript
                  agentChannel={transcript?.agentChannel ?? null}
                  stereo={stereo}
                  lines={lines.map(({ id, channel, startSec, endSec, text, uncertain }) => ({ id, channel, startSec, endSec, text, uncertain }))}
                />
              </section>
            )}
          </div>
        </CallPlayer>
      )}
    </>
  );
}
