import type { ReactNode } from "react";
import { formatInr, formatUsd } from "@/lib/format";
import { scoreBand } from "@/lib/rubric";

export type Tone = "neutral" | "info" | "good" | "warn" | "bad";

const TONES: Record<Tone, string> = {
  neutral: "bg-soft text-muted",
  info: "bg-info-soft text-info",
  good: "bg-good-soft text-good",
  warn: "bg-warn-soft text-warn",
  bad: "bg-bad-soft text-bad",
};

export function Badge({ tone = "neutral", children }: { tone?: Tone; children: ReactNode }) {
  return (
    <span className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-full px-2.5 py-0.5 text-xs font-medium ${TONES[tone]}`}>
      {children}
    </span>
  );
}

const BAND_TONES = { Excellent: "good", Good: "good", "Needs improvement": "warn", Poor: "bad" } as const;

export const bandTone = (score: number): Tone => BAND_TONES[scoreBand(score)];

/** Score out of 100 with its band in words, so colour is never the only cue. */
export function Score({ score }: { score: number }) {
  return (
    <span className="inline-flex items-center gap-2">
      <span className="w-7 text-right text-base font-semibold tabular-nums">{score}</span>
      <Badge tone={bandTone(score)}>{scoreBand(score)}</Badge>
    </span>
  );
}

export function PageHeader({ title, note, children }: { title: string; note?: ReactNode; children?: ReactNode }) {
  return (
    <header className="mb-6 flex flex-wrap items-end justify-between gap-4">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">{title}</h1>
        {note && <p className="mt-1 text-sm text-muted">{note}</p>}
      </div>
      {children && <div className="flex flex-wrap gap-2">{children}</div>}
    </header>
  );
}

/** Rupees first, with the dollars OpenAI charges underneath. */
export function Money({ usd }: { usd: number }) {
  return (
    <>
      {formatInr(usd)}
      <span className="block text-xs font-normal tracking-normal text-muted">{formatUsd(usd)}</span>
    </>
  );
}

export function Stat({ label, value, note }: { label: string; value: ReactNode; note?: ReactNode }) {
  return (
    <div className="card px-5 py-4">
      <p className="text-sm text-muted">{label}</p>
      <p className="mt-1 text-2xl font-semibold tracking-tight">{value}</p>
      {note && <p className="mt-0.5 text-xs text-muted">{note}</p>}
    </div>
  );
}

export function Notice({ tone, children }: { tone: Tone; children: ReactNode }) {
  return (
    <p role={tone === "bad" ? "alert" : "status"} className={`rounded-lg px-3 py-2 text-sm ${TONES[tone]}`}>
      {children}
    </p>
  );
}

export function Field({ label, hint, children }: { label: string; hint?: string; children: ReactNode }) {
  return (
    <label className="block text-sm">
      <span className="mb-1 block font-medium">{label}</span>
      {children}
      {hint && <span className="mt-1 block text-xs text-muted">{hint}</span>}
    </label>
  );
}
