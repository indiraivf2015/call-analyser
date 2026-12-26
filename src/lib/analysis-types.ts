import type { CriterionId, CriticalFailureId } from "./rubric";

/** A quote confirmed to be in the transcript. */
export type Evidence = { startSec: number; agent: boolean; quote: string };

export type CallMetrics = {
  /** Agent's share of all speech, 0-1. */
  agentTalkShare: number | null;
  /** Times the agent started a real turn while the customer was still talking. */
  agentInterruptions: number;
  /** Median seconds before the agent answers. */
  agentResponseSec: number | null;
  /** Stretches of 10 seconds or more when nobody spoke. */
  longSilences: number;
  longestSilenceSec: number;
};

export type CriticalDecision = "pending" | "confirmed" | "dismissed";

export type CriticalFailure = {
  type: CriticalFailureId;
  explanation: string;
  evidence: Evidence[];
  /** How many AI passes reported it, out of passScores.length. */
  reportedBy: number;
  decision: CriticalDecision;
  /** Name of the person who decided. */
  decidedBy?: string;
};

export type AnalysisResult = {
  summary: string;
  queries: Array<{ query: string; outcome: "resolved" | "partly" | "unresolved"; explanation: string; evidence: Evidence[] }>;
  criteria: Record<CriterionId, { rating: number | null; reason: string; evidence: Evidence[] }>;
  strengths: Array<{ point: string; evidence: Evidence[] }>;
  weaknesses: Array<{ point: string; evidence: Evidence[] }>;
  recommendations: Array<{ action: string; example: string }>;
  /** Reported by AI. Only a person's "confirmed" decision caps the score. */
  criticalFailures: CriticalFailure[];
  metrics: CallMetrics;
  /** Score before any critical failure cap. */
  scoreBeforeCap: number | null;
  /** Total score from each AI pass on its own. A wide spread means the score is less certain. */
  passScores: number[];
  /** Quotes GPT gave that were not in the transcript, and so were removed. */
  rejectedQuotes: number;
};
