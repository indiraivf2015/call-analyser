export type Usage = { model: string; audioSec?: number; inputTokens?: number; cachedTokens?: number; outputTokens?: number };

/** OpenAI list prices in US dollars, checked 26 Dec 2026. Saved costs keep the price of the day they were made. */
const PER_AUDIO_MINUTE: Record<string, number> = { "gpt-transcribe": 0.0045 };
const PER_MILLION_TOKENS: Record<string, { input: number; cached: number; output: number }> = {
  "gpt-5.4": { input: 2.5, cached: 0.25, output: 15 },
  "gpt-5.4-mini": { input: 0.75, cached: 0.075, output: 4.5 },
};

export function costOf(u: Usage): number | null {
  const perMinute = PER_AUDIO_MINUTE[u.model];
  if (perMinute !== undefined) return ((u.audioSec ?? 0) / 60) * perMinute;
  const price = PER_MILLION_TOKENS[u.model];
  if (!price) return null;
  const { inputTokens = 0, cachedTokens = 0, outputTokens = 0 } = u;
  return ((inputTokens - cachedTokens) * price.input + cachedTokens * price.cached + outputTokens * price.output) / 1e6;
}

/** RBI reference rate of 23 Dec 2026. OpenAI charges in dollars, so rupee amounts are a guide. Update both lines together. */
export const INR_PER_USD = 92.91;
export const INR_RATE_DATE = "23 Dec 2026";

/** Scoring alone, about the same for every call. */
export const SCORING_USD = 0.17;

/** Rough cost of one Analyse call click, from the first 5 calls: speech sent was 1.25x the call length. */
export function estimateUsd(durationSec: number, transcribed = false): number {
  return (transcribed ? 0 : (durationSec / 60) * 1.25 * PER_AUDIO_MINUTE["gpt-transcribe"]!) + SCORING_USD;
}
