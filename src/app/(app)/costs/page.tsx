import { Download } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { Money, Notice, PageHeader, Stat } from "@/components/ui";
import { pageUser } from "@/lib/auth";
import { CAN_ANALYSE } from "@/lib/call-state";
import { formatDuration, formatInr, formatIst, formatUsd, plural, shortId } from "@/lib/format";
import { estimateUsd, INR_PER_USD, INR_RATE_DATE } from "@/lib/prices";
import { costsByCall, costTotals, listCalls } from "@/lib/queries";

export const metadata: Metadata = { title: "Costs" };

export default async function CostsPage() {
  await pageUser("admin");
  const [rows, totals, calls] = await Promise.all([costsByCall(), costTotals(), listCalls()]);
  const waiting = calls.filter((c) => CAN_ANALYSE.includes(c.state));
  const remaining = waiting.reduce((sum, c) => sum + estimateUsd(c.durationSec ?? 0, c.transcript === "done"), 0);
  const add = (key: "transcription" | "check" | "scoring" | "total") => rows.reduce((sum, r) => sum + r[key], 0);

  return (
    <>
      <PageHeader title="Costs" note="What each analysed call cost, in rupees and US dollars">
        {rows.length > 0 && (
          <a href="/costs/export" className="btn btn-quiet">
            <Download className="size-4" aria-hidden /> Download CSV
          </a>
        )}
      </PageHeader>

      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <Stat label="Spent so far" value={formatInr(totals.total)} note={`${formatUsd(totals.total)}, ${plural(rows.length, "call")}`} />
        <Stat label="This month" value={formatInr(totals.month)} note={formatUsd(totals.month)} />
        <Stat label="Average per call" value={rows.length ? formatInr(totals.total / rows.length) : "-"} note={rows.length ? formatUsd(totals.total / rows.length) : undefined} />
        <Stat label="To analyse the rest" value={formatInr(remaining)} note={`${formatUsd(remaining)}, ${plural(waiting.length, "call")}, estimate`} />
      </div>

      {totals.unpriced > 0 && (
        <div className="mt-4">
          <Notice tone="warn">{totals.unpriced} AI steps used a model with no saved price, so the totals are too low.</Notice>
        </div>
      )}

      <section className="card relative mt-4 overflow-x-auto">
        {rows.length === 0 ? (
          <p className="px-6 py-14 text-center text-sm text-muted">No costs yet. They appear here after a call is analysed.</p>
        ) : (
          <table className="w-full text-sm">
            <thead className="border-b border-line">
              <tr>
                <th className="th">Call</th>
                <th className="th">Recorded</th>
                <th className="th">Length</th>
                <th className="th text-right!">Cost of call</th>
                <th className="th text-right!">Transcription</th>
                <th className="th text-right!">Speaker check</th>
                <th className="th text-right!">Scoring</th>
                <th className="th">Last charged</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {rows.map((r) => (
                <tr key={r.id} className="hover:bg-canvas">
                  <td className="td">
                    <Link href={`/calls/${r.id}`} title={r.externalId ?? r.fileName} className="font-medium text-brand-dark hover:underline">
                      {shortId(r)}
                    </Link>
                  </td>
                  <td className="td whitespace-nowrap">{formatIst(r.recordedAt ?? r.createdAt)}</td>
                  <td className="td tabular-nums">{formatDuration(r.durationSec)}</td>
                  <td className="td text-right font-semibold tabular-nums"><Money usd={r.total} /></td>
                  <td className="td text-right tabular-nums"><Money usd={r.transcription} /></td>
                  <td className="td text-right tabular-nums"><Money usd={r.check} /></td>
                  <td className="td text-right tabular-nums"><Money usd={r.scoring} /></td>
                  <td className="td whitespace-nowrap text-muted">{formatIst(r.lastUsed)}</td>
                </tr>
              ))}
            </tbody>
            <tfoot className="border-t-2 border-line font-semibold">
              <tr>
                <td className="td" colSpan={3}>
                  Total
                </td>
                <td className="td text-right tabular-nums"><Money usd={add("total")} /></td>
                <td className="td text-right tabular-nums"><Money usd={add("transcription")} /></td>
                <td className="td text-right tabular-nums"><Money usd={add("check")} /></td>
                <td className="td text-right tabular-nums"><Money usd={add("scoring")} /></td>
                <td />
              </tr>
            </tfoot>
          </table>
        )}
      </section>
      <p className="mt-4 text-xs text-muted">
        One Analyse call click pays for transcription, the speaker check and scoring. Cost of call is all three together. Worked out from recorded usage at OpenAI&apos;s list prices on 26 Dec 2026, before tax. Scoring again, for example after changing the agent side, is added to the call. OpenAI charges in dollars. Rupees use ₹{INR_PER_USD} per dollar, the RBI reference rate of {INR_RATE_DATE}, so your card may be charged a little differently. Your OpenAI bill is the final figure.
      </p>
    </>
  );
}
