/** A job reports in every 20 seconds. After this long without news, the app must have been stopped. */
export const JOB_STALE_MS = 2 * 60 * 1000;

type Input = {
  status: "ready" | "invalid";
  transcript: "processing" | "done" | "failed" | null;
  analysis: "processing" | "done" | "failed" | null;
  flagged: boolean | null;
  job: "queued" | "transcribing" | "scoring" | "done" | "failed" | null;
  jobUpdatedAt: Date | null;
};

export const CALL_STATES = {
  unreadable: { label: "Unreadable", tone: "neutral" },
  new: { label: "Not analysed", tone: "neutral" },
  queued: { label: "Waiting", tone: "info" },
  transcribing: { label: "Transcribing", tone: "info" },
  scoring: { label: "Scoring", tone: "info" },
  transcribed: { label: "Not analysed", tone: "neutral" },
  failed: { label: "Failed", tone: "bad" },
  interrupted: { label: "Interrupted", tone: "bad" },
  review: { label: "Needs decision", tone: "warn" },
  analysed: { label: "Analysed", tone: "good" },
} as const;

export type CallState = keyof typeof CALL_STATES;

export const ACTIVE: CallState[] = ["queued", "transcribing", "scoring"];
export const CAN_ANALYSE: CallState[] = ["new", "transcribed", "failed", "interrupted"];

export function callState(c: Input, now = Date.now()): CallState {
  if (c.status === "invalid") return "unreadable";
  if (c.job === "queued" || c.job === "transcribing" || c.job === "scoring") {
    return now - (c.jobUpdatedAt?.getTime() ?? 0) > JOB_STALE_MS ? "interrupted" : c.job;
  }
  if (c.analysis === "done") return c.flagged ? "review" : "analysed";
  if (c.job === "failed" || c.analysis === "failed" || c.transcript === "failed") return "failed";
  return c.transcript === "done" ? "transcribed" : "new";
}
