import { eq } from "drizzle-orm";
import { ArrowRight } from "lucide-react";
import Link from "next/link";
import { AutoRefresh } from "@/components/auto-refresh";
import { PageHeader, Score, Stat } from "@/components/ui";
import { getDb } from "@/db";
import { analyses } from "@/db/schema";
import { pageUser } from "@/lib/auth";
import { ACTIVE, CAN_ANALYSE } from "@/lib/call-state";
import { formatDuration, formatInr, formatIst, formatUsd, plural, shortId } from "@/lib/format";
import { costTotals, listCalls } from "@/lib/queries";
import { CRITERIA, scoreBand } from "@/lib/rubric";

const BANDS = [
  { name: "Excellent", range: "85 and over" },
  { name: "Good", range: "70 to 84" },
  { name: "Needs improvement", range: "50 to 69" },
  { name: "Poor", range: "Below 50" },
] as const;

const average = (n: number[]) => (n.length ? n.reduce((a, b) => a + b, 0) / n.length : null);

function Bar({ share }: { share: number }) {
  return (
    <span className="block h-2 rounded-r bg-soft">
      <span className="block h-2 rounded-r bg-brand" style={{ width: `${share * 100}%` }} />
    </span>
  );
}

export default async function OverviewPage() {
  const user = await pageUser();
  const admin = user.role === "admin";
  const [calls, results, costs] = await Promise.all([
    listCalls(),
    getDb().select({ result: analyses.result }).from(analyses).where(eq(analyses.status, "done")),
    admin ? costTotals() : null,
  ]);
  const scored = calls.filter((c) => c.analysis === "done" && c.score !== null);
  const mean = average(scored.map((c) => c.score!));
  const waiting = calls.filter((c) => CAN_ANALYSE.includes(c.state)).length;
  const review = calls.filter((c) => c.state === "review");
  const criteria = CRITERIA.map((c) => ({
    ...c,
    value: average(results.flatMap((r) => r.result?.criteria[c.id].rating ?? [])),
  })).sort((a, b) => (a.value ?? 9) - (b.value ?? 9));
  const latest = [...scored].sort((a, b) => b.analysedAt!.getTime() - a.analysedAt!.getTime()).slice(0, 6);

  return (
    <>
      <AutoRefresh active={calls.some((c) => ACTIVE.includes(c.state))} />
      <PageHeader title="Overview" note={`${scored.length} of ${calls.filter((c) => c.status === "ready").length} usable calls analysed`}>
        {waiting > 0 && (
          <Link href="/calls?show=todo" className="btn btn-primary">
            {plural(waiting, "call")} to analyse <ArrowRight className="size-4" aria-hidden />
          </Link>
        )}
      </PageHeader>

      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <Stat label="Average score" value={mean === null ? "-" : Math.round(mean)} note={mean === null ? "No calls scored yet" : scoreBand(Math.round(mean))} />
        <Stat label="Calls analysed" value={scored.length} note={`${waiting} still to do`} />
        <Stat
          label="Need your decision"
          value={review.length}
          note={review.length ? <Link className="text-brand hover:underline" href="/calls?show=review">Review them</Link> : "No open critical failures"}
        />
        {costs ? (
          <Stat label="Spent this month" value={formatInr(costs.month)} note={<>{formatUsd(costs.month)} · <Link className="text-brand hover:underline" href="/costs">See every call</Link></>} />
        ) : (
          <Stat label="Unreadable files" value={calls.filter((c) => c.state === "unreadable").length} note="Need exporting again" />
        )}
      </div>

      <div className="mt-4 grid gap-4 lg:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)]">
        <section className="card p-5">
          <h2 className="font-semibold">Where agents need help</h2>
          <p className="text-sm text-muted">Average rating out of 5, lowest first</p>
          <ul className="mt-4 space-y-3 text-sm">
            {criteria.map((c) => (
              <li key={c.id} className="grid grid-cols-[minmax(0,1fr)_minmax(0,1fr)_2.5rem] items-center gap-4">
                <span>{c.name}</span>
                {c.value === null ? <span className="text-muted">{c.guide ? "No ratings yet" : "Needs approved FAQs"}</span> : <Bar share={c.value / 5} />}
                <span className="text-right font-medium tabular-nums">{c.value?.toFixed(1) ?? "-"}</span>
              </li>
            ))}
          </ul>
        </section>

        <section className="card p-5">
          <h2 className="font-semibold">Calls by score</h2>
          <p className="text-sm text-muted">How many calls fall in each band</p>
          <ul className="mt-4 space-y-4 text-sm">
            {BANDS.map((b) => {
              const n = scored.filter((c) => scoreBand(c.score!) === b.name).length;
              return (
                <li key={b.name}>
                  <span className="mb-1.5 flex justify-between gap-3">
                    <span>
                      {b.name} <span className="text-muted">{b.range}</span>
                    </span>
                    <span className="font-medium tabular-nums">{n}</span>
                  </span>
                  <Bar share={scored.length ? n / scored.length : 0} />
                </li>
              );
            })}
          </ul>
        </section>
      </div>

      <section className="card mt-4">
        <h2 className="px-5 pt-5 font-semibold">Latest analysed calls</h2>
        {latest.length === 0 ? (
          <p className="px-5 pb-6 pt-2 text-sm text-muted">None yet. Open Calls and press Analyse call on any recording.</p>
        ) : (
          <ul className="mt-2 divide-y divide-line text-sm">
            {latest.map((c) => (
              <li key={c.id}>
                <Link href={`/calls/${c.id}`} className="grid grid-cols-[6rem_minmax(0,1fr)_auto] items-center gap-4 px-5 py-3 hover:bg-canvas">
                  <span className="truncate font-medium text-brand-dark">{shortId(c)}</span>
                  <span className="text-muted">
                    {formatIst(c.recordedAt ?? c.createdAt)}, {formatDuration(c.durationSec)}
                  </span>
                  <Score score={c.score!} />
                </Link>
              </li>
            ))}
          </ul>
        )}
      </section>
      <p className="mt-4 text-xs text-muted">Scores come from AI and have not been checked against human scores yet. Do not use them for appraisals.</p>
    </>
  );
}
