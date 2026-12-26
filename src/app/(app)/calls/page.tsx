import { Search } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { AnalyseButton } from "@/components/analyse-button";
import { AutoRefresh } from "@/components/auto-refresh";
import { StateBadge } from "@/components/state-badge";
import { PageHeader, Score } from "@/components/ui";
import { UploadCalls } from "@/components/upload-calls";
import { pageUser } from "@/lib/auth";
import { ACTIVE, CAN_ANALYSE, type CallState } from "@/lib/call-state";
import { formatDuration, formatIst, plural, shortId } from "@/lib/format";
import { listCalls } from "@/lib/queries";
import { hasRole } from "@/lib/roles";

export const metadata: Metadata = { title: "Calls" };

const PAGE_SIZE = 25;
const TABS: Array<{ id: string; label: string; states: CallState[] | null }> = [
  { id: "all", label: "All", states: null },
  { id: "todo", label: "To analyse", states: CAN_ANALYSE },
  { id: "running", label: "Running", states: ACTIVE },
  { id: "analysed", label: "Analysed", states: ["analysed", "review"] },
  { id: "review", label: "Needs decision", states: ["review"] },
  { id: "unreadable", label: "Unreadable", states: ["unreadable"] },
];

type Search = Promise<{ q?: string | string[]; show?: string | string[]; page?: string | string[] }>;
const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v) ?? "";

export default async function CallsPage({ searchParams }: { searchParams: Search }) {
  const user = await pageUser();
  const params = await searchParams;
  const all = await listCalls();
  const q = one(params.q).trim();
  const tab = TABS.find((t) => t.id === one(params.show)) ?? TABS[0]!;
  const found = q ? all.filter((c) => `${c.externalId ?? ""} ${c.fileName}`.toLowerCase().includes(q.toLowerCase())) : all;
  const inTab = (states: CallState[] | null) => (states ? found.filter((c) => states.includes(c.state)) : found);
  const rows = inTab(tab.states);
  const pages = Math.max(1, Math.ceil(rows.length / PAGE_SIZE));
  const page = Math.min(pages, Math.max(1, Math.floor(Number(one(params.page))) || 1));
  const canEdit = hasRole(user.role, "auditor");

  const link = (show: string, p = 1) => {
    const s = new URLSearchParams({ ...(q && { q }), ...(show !== "all" && { show }), ...(p > 1 && { page: String(p) }) });
    return s.size ? `/calls?${s}` : "/calls";
  };

  return (
    <>
      <AutoRefresh active={all.some((c) => ACTIVE.includes(c.state))} />
      <PageHeader title="Calls" note={plural(all.length, "recording")}>
        {canEdit && <UploadCalls />}
      </PageHeader>

      <div className="card">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line p-3">
          <nav aria-label="Filter calls" className="flex flex-wrap gap-1">
            {TABS.map((t) => (
              <Link
                key={t.id}
                href={link(t.id)}
                aria-current={t.id === tab.id ? "page" : undefined}
                className={`rounded-lg px-3 py-1.5 text-sm ${t.id === tab.id ? "bg-brand-soft font-medium text-brand-dark" : "text-muted hover:bg-soft"}`}
              >
                {t.label} <span className="tabular-nums opacity-80">{inTab(t.states).length}</span>
              </Link>
            ))}
          </nav>
          <form action="/calls" className="relative w-full sm:w-60">
            {tab.id !== "all" && <input type="hidden" name="show" value={tab.id} />}
            <Search className="pointer-events-none absolute left-3 top-2.5 size-4 text-muted" aria-hidden />
            <input key={q} name="q" defaultValue={q} aria-label="Search by call ID" placeholder="Search call ID" className="field pl-9" />
          </form>
        </div>

        {rows.length === 0 ? (
          <p className="px-6 py-14 text-center text-sm text-muted">
            {q ? `No calls match “${q}” here.` : all.length === 0 ? "No recordings yet. Upload some to start." : "Nothing here right now."}
          </p>
        ) : (
          <div className="relative overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="border-b border-line">
                <tr>
                  <th className="th">Call</th>
                  <th className="th">Recorded</th>
                  <th className="th">Length</th>
                  <th className="th">Languages</th>
                  <th className="th">Status</th>
                  <th className="th">Score</th>
                  <th className="th">
                    <span className="sr-only">Action</span>
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {rows.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE).map((c) => (
                  <tr key={c.id} className="hover:bg-canvas">
                    <td className="td max-w-56">
                      <Link href={`/calls/${c.id}`} title={c.externalId ?? c.fileName} className="block truncate font-medium text-brand-dark hover:underline">
                        {shortId(c)}
                      </Link>
                    </td>
                    <td className="td whitespace-nowrap">{c.recordedAt ? formatIst(c.recordedAt) : `Added ${formatIst(c.createdAt)}`}</td>
                    <td className="td tabular-nums">{formatDuration(c.durationSec)}</td>
                    <td className="td text-muted">{c.languages?.join(", ") || "-"}</td>
                    <td className="td" title={c.state === "failed" ? (c.jobError ?? undefined) : undefined}>
                      <StateBadge state={c.state} />
                    </td>
                    <td className="td">{c.analysis === "done" && c.score !== null ? <Score score={c.score} /> : <span className="text-muted">-</span>}</td>
                    <td className="td text-right">
                      {canEdit && CAN_ANALYSE.includes(c.state) ? (
                        <AnalyseButton
                          callId={c.id}
                          durationSec={c.durationSec ?? 0}
                          transcribed={c.transcript === "done"}
                          retry={c.state === "failed" || c.state === "interrupted"}
                        />
                      ) : (
                        c.state !== "unreadable" && (
                          <Link href={`/calls/${c.id}`} className="btn text-brand hover:bg-brand-soft">
                            Open
                          </Link>
                        )
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {pages > 1 && (
          <div className="flex items-center justify-between gap-4 border-t border-line px-4 py-3 text-sm">
            <p className="text-muted">
              {(page - 1) * PAGE_SIZE + 1} to {Math.min(page * PAGE_SIZE, rows.length)} of {rows.length}
            </p>
            <div className="flex gap-2">
              {page > 1 && (
                <Link href={link(tab.id, page - 1)} className="btn btn-quiet">
                  Previous
                </Link>
              )}
              {page < pages && (
                <Link href={link(tab.id, page + 1)} className="btn btn-quiet">
                  Next
                </Link>
              )}
            </div>
          </div>
        )}
      </div>
    </>
  );
}
