import type { CallMetrics } from "./analysis-types";
import type { Region } from "./audio-clips";

const REAL_TURN_SEC = 1; // shorter sounds are usually "haan" or "ok", not a turn
const REAL_OVERLAP_SEC = 1; // brief overlaps are normal when people take turns
const LONG_SILENCE_SEC = 10;
const MAX_RESPONSE_SEC = 15; // beyond this it is a hold, not a reply

export function measureCall(agent: Region[], customer: Region[], durationSec: number): CallMetrics {
  const total = (rs: Region[]) => rs.reduce((sum, r) => sum + r.end - r.start, 0);
  const speech = total(agent) + total(customer);

  const agentInterruptions = agent.filter(
    (a) =>
      a.end - a.start >= REAL_TURN_SEC && customer.some((c) => c.start < a.start - 1 && Math.min(c.end, a.end) - a.start >= REAL_OVERLAP_SEC),
  ).length;

  const delays: number[] = [];
  for (const [i, c] of customer.entries()) {
    const next = agent.find((a) => a.start >= c.end);
    const customerNext = customer[i + 1];
    if (!next || (customerNext && customerNext.start < next.start)) continue;
    if (agent.some((a) => a.start < c.end && a.end > c.end)) continue; // agent was already talking
    if (next.start - c.end <= MAX_RESPONSE_SEC) delays.push(next.start - c.end);
  }
  delays.sort((a, b) => a - b);

  const silences: number[] = [];
  let quietFrom = 0;
  for (const r of [...agent, ...customer].sort((a, b) => a.start - b.start)) {
    if (r.start > quietFrom) silences.push(r.start - quietFrom);
    quietFrom = Math.max(quietFrom, r.end);
  }
  silences.push(Math.max(0, durationSec - quietFrom));

  return {
    agentTalkShare: speech > 0 ? total(agent) / speech : null,
    agentInterruptions,
    agentResponseSec: delays[Math.floor(delays.length / 2)] ?? null,
    longSilences: silences.filter((s) => s >= LONG_SILENCE_SEC).length,
    longestSilenceSec: Math.max(...silences),
  };
}
