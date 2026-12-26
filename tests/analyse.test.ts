import { describe, expect, it } from "vitest";
import { buildResult, middleRating, type GptOutput } from "../src/lib/analyse";
import { decide, keepDecisions, outcomeOf } from "../src/lib/critical";
import { verifyEvidence } from "../src/lib/evidence";
import { measureCall } from "../src/lib/metrics";
import { computeScore, CRITERIA, scoreBand, type CriterionId } from "../src/lib/rubric";

const all = (n: number | null) => Object.fromEntries(CRITERIA.map((c) => [c.id, n])) as Record<CriterionId, number | null>;

describe("scoring", () => {
  it("has weights adding to 100", () => expect(CRITERIA.reduce((s, c) => s + c.weight, 0)).toBe(100));
  it("rescales when a criterion does not apply", () => {
    expect(computeScore(all(5))).toBe(100);
    expect(computeScore({ ...all(3), accuracy: null })).toBe(60);
    // 25*5 of 85 points at 5, the rest at 0
    expect(computeScore({ ...all(0), accuracy: null, resolution: 5 })).toBe(29);
    expect(computeScore(all(null))).toBeNull();
  });
  it("uses the agreed bands", () => {
    expect([85, 84, 70, 69, 50, 49].map(scoreBand)).toEqual(["Excellent", "Good", "Good", "Needs improvement", "Needs improvement", "Poor"]);
  });
});

const lines = [
  { startSec: 1, agent: true, text: "नमस्ते मैम, how can I help?" },
  { startSec: 5, agent: false, text: "मुझे appointment चाहिए।" },
  { startSec: 9, agent: true, text: "ज़रूर, Monday morning ठीक है?" },
];

describe("verifyEvidence", () => {
  it("accepts exact quotes, ignoring punctuation and an off-by-one line", () => {
    const r = verifyEvidence([{ line: 1, quote: "नमस्ते मैम how can I help" }, { line: 1, quote: "appointment चाहिए" }], lines);
    expect(r.rejected).toBe(0);
    expect(r.evidence.map((e) => e.startSec)).toEqual([1, 5]);
  });
  it("rejects invented, translated, empty and partial-word quotes", () => {
    const bad = ["We guarantee success", "I want an appointment", "", "app"];
    expect(verifyEvidence(bad.map((quote) => ({ line: 2, quote })), lines)).toEqual({ evidence: [], rejected: 4 });
  });
});

describe("buildResult", () => {
  const metrics = measureCall([], [], 10);
  const r5 = { reason: "", evidence: [], rating: "5" as const };
  const output = (criticalFailures: GptOutput["criticalFailures"]): GptOutput => ({
    summary: "", queries: [], strengths: [], weaknesses: [], recommendations: [], criticalFailures,
    criteria: Object.fromEntries(CRITERIA.filter((c) => c.guide).map((c) => [c.id, r5])) as GptOutput["criteria"],
  });
  it("marks accuracy not applicable", () => {
    const result = buildResult([output([])], lines, metrics);
    expect(outcomeOf(result).score).toBe(100);
    expect(result.criteria.accuracy.rating).toBeNull();
  });
  const failure = (line: number, quote: string) => [{ type: "rudeness" as const, explanation: "", evidence: [{ line, quote }] }];
  const run = (...f: ReturnType<typeof failure>[]) => buildResult(f.map(output), lines, metrics);
  const real = failure(3, "Monday morning");
  it("reports critical failures only in the agent's own words", () => {
    expect(run(real, [], []).criticalFailures).toMatchObject([{ reportedBy: 1, decision: "pending" }]);
    const invented = failure(3, "go away");
    const customer = failure(2, "appointment चाहिए");
    expect(run(invented, invented, customer).criticalFailures).toEqual([]);
  });
  it("caps the score only after a person confirms", () => {
    const found = run(real, real, real);
    expect(outcomeOf(found)).toEqual({ score: 100, flagged: true });
    expect(outcomeOf(decide(found, "rudeness", "confirmed"))).toEqual({ score: 40, flagged: false });
    expect(outcomeOf(decide(found, "rudeness", "dismissed"))).toEqual({ score: 100, flagged: false });
    expect(outcomeOf({ ...decide(found, "rudeness", "confirmed"), scoreBeforeCap: 20 }).score).toBe(20);
  });
  it("keeps a person's decision when scored again", () => {
    const confirmed = decide(run(real, [], []), "rudeness", "confirmed");
    expect(outcomeOf(keepDecisions(confirmed, run(real, real, real))).score).toBe(40);
    expect(outcomeOf(keepDecisions(confirmed, run([], [], []))).score).toBe(40);
    expect(outcomeOf(keepDecisions(null, run(real, [], []))).flagged).toBe(true);
  });
  it("takes the middle rating", () => {
    const pick = (...r: Array<number | null>) => middleRating(r.map((rating) => ({ rating, reason: "", evidence: [] }))).rating;
    expect(pick(5, 2, 3)).toBe(3);
    expect(pick(null, 4, 2)).toBe(2);
    expect(pick(null, null, 4)).toBeNull();
  });
});

it("measures the conversation", () => {
  const agent = [{ start: 0, end: 4 }, { start: 12, end: 15 }, { start: 40, end: 41 }];
  const customer = [{ start: 5, end: 10 }, { start: 13, end: 13.4 }, { start: 36, end: 45 }];
  const m = measureCall(agent, customer, 60);
  expect(m.agentTalkShare).toBeCloseTo(8 / 22.4);
  expect(m.agentInterruptions).toBe(1);
  expect(m.agentResponseSec).toBe(2);
  expect(m.longSilences).toBe(2);
  expect(m.longestSilenceSec).toBe(21);
});
