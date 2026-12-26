import type { Evidence } from "./analysis-types";

export type NumberedLine = { startSec: number; agent: boolean; text: string };

const normalise = (text: string) =>
  text.normalize("NFC").toLowerCase().replace(/[^\p{L}\p{M}\p{N}]+/gu, " ").trim();

/**
 * Keeps only quotes that are really in the transcript. Line numbers start at 1. GPT is sometimes a line
 * out, so nearby lines are searched too, but the words themselves must match.
 */
export function verifyEvidence(claims: Array<{ line: number; quote: string }>, lines: NumberedLine[]) {
  const evidence: Evidence[] = [];
  let rejected = 0;
  for (const { line, quote } of claims) {
    const wanted = normalise(quote);
    const found = wanted
      ? [0, -1, 1, -2, 2].map((d) => lines[line - 1 + d]).find((l) => l && ` ${normalise(l.text)} `.includes(` ${wanted} `))
      : undefined;
    if (found) evidence.push({ startSec: found.startSec, agent: found.agent, quote: quote.trim() });
    else rejected++;
  }
  return { evidence, rejected };
}
