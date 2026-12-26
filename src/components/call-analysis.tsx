import { ChevronDown, CircleAlert, CircleCheck, CircleDashed, CircleX, Lightbulb } from "lucide-react";
import type { ReactNode } from "react";
import { decideCritical } from "@/app/(app)/calls/[id]/actions";
import type { AnalysisResult, Evidence } from "@/lib/analysis-types";
import { formatDuration, plural } from "@/lib/format";
import { CRITERIA, CRITICAL_CAP, CRITICAL_FAILURES, scoreBand } from "@/lib/rubric";
import { PlayButton } from "./call-player";
import { Badge, bandTone } from "./ui";

const OUTCOMES = {
  resolved: { label: "Resolved", tone: "good", icon: CircleCheck, color: "text-good" },
  partly: { label: "Partly resolved", tone: "warn", icon: CircleDashed, color: "text-warn" },
  unresolved: { label: "Not resolved", tone: "bad", icon: CircleX, color: "text-bad" },
} as const;

const CRITICAL_TITLES = {
  pending: "Possible critical failure: needs a decision",
  confirmed: "Critical failure confirmed: score capped",
  dismissed: "Critical failure dismissed",
} as const;

const RING = { good: "var(--color-good)", warn: "#c77700", bad: "var(--color-bad)", neutral: "", info: "" };

function Quotes({ items }: { items: Evidence[] }) {
  if (items.length === 0) return null;
  return (
    <ul className="mt-2 space-y-2">
      {items.map((e, i) => (
        <li key={i} className="flex items-start gap-2.5">
          <PlayButton seconds={e.startSec} />
          <span className="text-muted">
            <span className="sr-only">{e.agent ? "Agent" : "Customer"}: </span>“{e.quote}”
          </span>
        </li>
      ))}
    </ul>
  );
}

function Card({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="card p-5">
      <h2 className="mb-4 font-semibold">{title}</h2>
      {children}
    </section>
  );
}

/** The score as a dial, with the number and band in text. */
function Dial({ score }: { score: number | null }) {
  if (score === null) return <p className="text-muted">No score</p>;
  const r = 42;
  const length = 2 * Math.PI * r;
  return (
    <div className="flex shrink-0 flex-col items-center gap-2">
      <div className="relative size-28">
        <svg viewBox="0 0 100 100" className="size-full -rotate-90" aria-hidden>
          <circle cx="50" cy="50" r={r} fill="none" stroke="var(--color-soft)" strokeWidth="9" />
          <circle
            cx="50"
            cy="50"
            r={r}
            fill="none"
            stroke={RING[bandTone(score)]}
            strokeWidth="9"
            strokeLinecap="round"
            strokeDasharray={`${(score / 100) * length} ${length}`}
          />
        </svg>
        <p className="absolute inset-0 flex flex-col items-center justify-center leading-none">
          <strong className="text-3xl font-semibold" data-score>
            {score}
          </strong>
          <span className="mt-1 text-xs text-muted">out of 100</span>
        </p>
      </div>
      <Badge tone={bandTone(score)}>{scoreBand(score)}</Badge>
    </div>
  );
}

function Rating({ value }: { value: number | null }) {
  if (value === null) return <span className="text-xs text-muted">Not applicable</span>;
  return (
    <span className="flex items-center gap-3">
      <span className="flex gap-0.5" aria-hidden>
        {[1, 2, 3, 4, 5].map((n) => (
          <span key={n} className={`h-2 w-5 rounded-sm ${n <= value ? "bg-brand" : "bg-line"}`} />
        ))}
      </span>
      <span className="w-7 text-right font-medium tabular-nums">{value}/5</span>
    </span>
  );
}

function Points({ title, empty, items }: { title: string; empty: string; items: AnalysisResult["strengths"] }) {
  return (
    <Card title={title}>
      {items.length === 0 ? (
        <p className="text-sm text-muted">{empty}</p>
      ) : (
        <ul className="space-y-5 text-sm leading-6">
          {items.map((p, i) => (
            <li key={i}>
              {p.point}
              <Quotes items={p.evidence} />
            </li>
          ))}
        </ul>
      )}
    </Card>
  );
}

type Props = { callId: string; score: number | null; result: AnalysisResult; readability: number | null; canDecide: boolean };

export function CallAnalysis({ callId, score, result: r, readability, canDecide }: Props) {
  const m = r.metrics;
  const facts: Array<[string, string]> = [
    ["Agent talk share", m.agentTalkShare === null ? "-" : `${Math.round(m.agentTalkShare * 100)}%`],
    ["Talked over customer", m.agentInterruptions === 0 ? "Never" : `About ${plural(m.agentInterruptions, "time")}`],
    ["Usual reply delay", m.agentResponseSec === null ? "-" : `${m.agentResponseSec.toFixed(1)} s`],
    ["Longest silence", formatDuration(m.longestSilenceSec)],
  ];
  return (
    <div className="space-y-4">
      {r.criticalFailures.map((f) => (
        <section key={f.type} className={`rounded-xl border p-5 text-sm leading-6 ${f.decision === "dismissed" ? "border-line bg-white" : "border-bad/40 bg-bad-soft"}`}>
          <h2 className={`flex items-center gap-2 text-base font-semibold ${f.decision === "dismissed" ? "" : "text-bad"}`}>
            <CircleAlert className="size-5" aria-hidden /> {CRITICAL_TITLES[f.decision]}
          </h2>
          <p className="mt-2">
            <strong className="font-medium">{CRITICAL_FAILURES[f.type]}.</strong> {f.explanation}
          </p>
          <Quotes items={f.evidence} />
          <p className="mt-3">
            Reported by {f.reportedBy} of {r.passScores.length} AI checks.
            {f.decision === "pending"
              ? ` Listen to the quote first. Confirming caps the score at ${CRITICAL_CAP}.`
              : ` ${f.decision === "confirmed" ? "Confirmed" : "Dismissed"}${f.decidedBy ? ` by ${f.decidedBy}` : ""}.`}
            {f.decision === "confirmed" && r.scoreBeforeCap !== null && ` Without the cap the score is ${r.scoreBeforeCap}.`}
          </p>
          {canDecide && (
            <div className="mt-3 flex flex-wrap gap-2">
              {f.decision !== "confirmed" && (
                <form action={decideCritical.bind(null, callId, f.type, "confirmed")}>
                  <button className="btn btn-danger">Confirm critical failure</button>
                </form>
              )}
              {f.decision !== "dismissed" && (
                <form action={decideCritical.bind(null, callId, f.type, "dismissed")}>
                  <button className="btn btn-quiet">Dismiss</button>
                </form>
              )}
            </div>
          )}
        </section>
      ))}

      <section className="card p-5">
        <div className="flex flex-col items-center gap-6 sm:flex-row">
          <Dial score={score} />
          <p className="leading-7">{r.summary}</p>
        </div>
        <dl className="mt-5 grid grid-cols-2 gap-x-4 gap-y-3 border-t border-line pt-4 text-sm md:grid-cols-4">
          {facts.map(([label, value]) => (
            <div key={label}>
              <dt className="text-muted">{label}</dt>
              <dd className="mt-0.5 font-medium">{value}</dd>
            </div>
          ))}
        </dl>
      </section>

      <Card title="Scores by criterion">
        <div className="-mt-2 divide-y divide-line text-sm">
          {CRITERIA.map((c) => {
            const item = r.criteria[c.id];
            return (
              <details key={c.id} className="group" open={item.rating !== null && item.rating <= 2}>
                <summary className="flex list-none items-center gap-3 py-3 [&::-webkit-details-marker]:hidden">
                  <ChevronDown className="size-4 shrink-0 -rotate-90 text-muted transition-transform group-open:rotate-0" aria-hidden />
                  <span className="min-w-0 flex-1">
                    <span className="font-medium">{c.name}</span> <span className="whitespace-nowrap text-xs text-muted">{c.weight} points</span>
                  </span>
                  <Rating value={item.rating} />
                </summary>
                <div className="pb-4 pl-7 leading-6">
                  <p>{item.reason}</p>
                  <Quotes items={item.evidence} />
                </div>
              </details>
            );
          })}
        </div>
      </Card>

      <Card title="What the customer wanted">
        {r.queries.length === 0 && <p className="text-sm text-muted">No clear query found.</p>}
        <ul className="space-y-5 text-sm leading-6">
          {r.queries.map((q, i) => {
            const { icon: Icon, label, tone, color } = OUTCOMES[q.outcome];
            return (
              <li key={i} className="flex gap-3">
                <Icon className={`mt-0.5 size-5 shrink-0 ${color}`} aria-hidden />
                <div className="min-w-0">
                  <p className="flex flex-wrap items-center gap-x-2">
                    <strong className="font-medium">{q.query}</strong> <Badge tone={tone}>{label}</Badge>
                  </p>
                  <p>{q.explanation}</p>
                  <Quotes items={q.evidence} />
                </div>
              </li>
            );
          })}
        </ul>
      </Card>

      <div className="grid gap-4 md:grid-cols-2">
        <Points title="Done well" empty="Nothing stood out." items={r.strengths} />
        <Points title="To improve" empty="Nothing stood out." items={r.weaknesses} />
      </div>

      <Card title="Coaching for the next call">
        {r.recommendations.length === 0 && <p className="text-sm text-muted">No recommendations.</p>}
        <ol className="space-y-4 text-sm leading-6">
          {r.recommendations.map((x, i) => (
            <li key={i} className="flex gap-3">
              <Lightbulb className="mt-0.5 size-5 shrink-0 text-brand" aria-hidden />
              <div>
                <p className="font-medium">{x.action}</p>
                {x.example && <p className="text-muted">Try: “{x.example}”</p>}
              </div>
            </li>
          ))}
        </ol>
      </Card>

      <p className="text-xs text-muted">
        Middle result of three AI checks ({r.passScores.join(", ")}), based on the transcript and not yet compared with human scores. Do not use it for appraisals.
        {readability !== null && readability <= 3 && " This transcript reads poorly in places, so take extra care."}
      </p>
    </div>
  );
}
