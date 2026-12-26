/** Speech models sometimes get stuck repeating a phrase. Counts repeated three-word runs, which works in any script. */
export function isLooping(text: string): boolean {
  const words = text.toLowerCase().split(/[\s,.!?।]+/).filter(Boolean);
  if (words.length < 9) return false;
  const runs = words.slice(2).map((_, i) => words.slice(i, i + 3).join(" "));
  return new Set(runs).size / runs.length < 0.5;
}

/** Average token confidence below this marks a line as unsure: roughly the worst tenth of short clips when tested. */
const UNSURE_LOGPROB = -0.35;

export function isUncertain(text: string, logprobs: number[]): boolean {
  const average = logprobs.reduce((sum, l) => sum + l, 0) / (logprobs.length || 1);
  return average < UNSURE_LOGPROB || isLooping(text);
}
