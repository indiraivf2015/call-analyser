import type { AnalysisResult, CriticalDecision } from "./analysis-types";
import { CRITICAL_CAP, type CriticalFailureId } from "./rubric";

/** What to store beside a result: the final score, and whether a person still has to decide something. */
export function outcomeOf(result: AnalysisResult): { score: number | null; flagged: boolean } {
  const capped = result.criticalFailures.some((f) => f.decision === "confirmed");
  const score = result.scoreBeforeCap;
  return {
    score: score !== null && capped ? Math.min(CRITICAL_CAP, score) : score,
    flagged: result.criticalFailures.some((f) => f.decision === "pending"),
  };
}

export function decide(result: AnalysisResult, type: CriticalFailureId, decision: CriticalDecision, decidedBy?: string): AnalysisResult {
  return {
    ...result,
    criticalFailures: result.criticalFailures.map((f) => (f.type === type ? { ...f, decision, decidedBy } : f)),
  };
}

/** Keeps a person's decisions when a call is scored again, including failures the AI missed this time. */
export function keepDecisions(previous: AnalysisResult | null, next: AnalysisResult): AnalysisResult {
  const decided = (previous?.criticalFailures ?? []).filter((f) => f.decision !== "pending");
  const merged = next.criticalFailures.map((f) => {
    const before = decided.find((d) => d.type === f.type);
    return before ? { ...f, decision: before.decision, decidedBy: before.decidedBy } : f;
  });
  const missed = decided.filter((d) => !next.criticalFailures.some((f) => f.type === d.type));
  return { ...next, criticalFailures: [...merged, ...missed] };
}
