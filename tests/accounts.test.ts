import { describe, expect, it } from "vitest";
import { callState, JOB_STALE_MS } from "../src/lib/call-state";
import { mapLimit } from "../src/lib/map-limit";
import { hashPassword, verifyPassword } from "../src/lib/password";
import { costOf } from "../src/lib/prices";
import { hasRole } from "../src/lib/roles";

it("hashes passwords with a fresh salt and verifies them", async () => {
  const hash = await hashPassword("correct horse");
  expect(hash).not.toBe(await hashPassword("correct horse"));
  expect(await verifyPassword("correct horse", hash)).toBe(true);
  expect(await verifyPassword("wrong horse", hash)).toBe(false);
  expect(await verifyPassword("anything", "")).toBe(false);
});

it("ranks roles", () => {
  expect([hasRole("admin", "auditor"), hasRole("viewer", "auditor"), hasRole("auditor", "admin")]).toEqual([true, false, false]);
});

it("prices usage, charging cached tokens less", () => {
  expect(costOf({ model: "gpt-transcribe", audioSec: 120 })).toBeCloseTo(0.009);
  expect(costOf({ model: "gpt-5.4", inputTokens: 10_000, cachedTokens: 4_000, outputTokens: 1_000 })).toBeCloseTo(0.031);
  expect(costOf({ model: "unknown", inputTokens: 5 })).toBeNull();
});

it("stops starting paid work after a failure", async () => {
  let started = 0;
  const run = mapLimit([...Array(50).keys()], 2, async (i) => {
    started++;
    if (i === 3) throw new Error("boom");
  });
  await expect(run).rejects.toThrow("boom");
  expect(started).toBeLessThan(6);
});

describe("callState", () => {
  const now = Date.now();
  const base = { status: "ready", transcript: null, analysis: null, flagged: null, job: null, jobUpdatedAt: null } as const;
  it("follows a call through its life", () => {
    expect(callState(base)).toBe("new");
    expect(callState({ ...base, status: "invalid" })).toBe("unreadable");
    expect(callState({ ...base, job: "scoring", jobUpdatedAt: new Date(now) }, now)).toBe("scoring");
    expect(callState({ ...base, job: "scoring", jobUpdatedAt: new Date(now - JOB_STALE_MS - 1) }, now)).toBe("interrupted");
    expect(callState({ ...base, transcript: "done", job: "failed" })).toBe("failed");
    expect(callState({ ...base, transcript: "done", analysis: "done", flagged: true, job: "done" })).toBe("review");
    expect(callState({ ...base, transcript: "done", analysis: "done", flagged: false })).toBe("analysed");
    expect(callState({ ...base, transcript: "done", job: "done" })).toBe("transcribed");
  });
});
