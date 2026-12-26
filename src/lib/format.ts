import { INR_PER_USD } from "./prices";

export function formatDuration(seconds: number | null): string {
  if (seconds === null) return "-";
  const total = Math.round(seconds);
  return `${Math.floor(total / 60)}:${String(total % 60).padStart(2, "0")}`;
}

const ist = new Intl.DateTimeFormat("en-IN", { dateStyle: "medium", timeStyle: "short", timeZone: "Asia/Kolkata" });

export function formatIst(date: Date | null): string {
  return date ? ist.format(date) : "-";
}

export const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? "" : "s"}`;

/** Small amounts keep more decimals, since one step can cost a fraction of a cent. */
export function formatUsd(usd: number): string {
  const digits = usd === 0 || usd >= 1 ? 2 : usd >= 0.01 ? 3 : 4;
  return `$${usd.toFixed(digits)}`;
}

const rupees = (digits: number) =>
  new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR", minimumFractionDigits: digits, maximumFractionDigits: digits });

/** Takes dollars and shows rupees. */
export const formatInr = (usd: number) => rupees(2).format(usd * INR_PER_USD);

/** For prices given before the work is done. */
export const formatEstimate = (usd: number) => `about ${rupees(0).format(usd * INR_PER_USD)} ($${usd.toFixed(2)})`;

/** Call IDs share a long prefix, so people tell them apart by the ending. */
export function shortId(call: { externalId: string | null; fileName: string }): string {
  return call.externalId ? call.externalId.slice(-6) : call.fileName;
}
