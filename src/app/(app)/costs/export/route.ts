import { allowedUser } from "@/lib/auth";
import { INR_PER_USD } from "@/lib/prices";
import { costsByCall } from "@/lib/queries";

/** Quotes a value, and stops Excel from running text that starts like a formula. */
function cell(value: string | number): string {
  const text = typeof value === "string" && /^[=+\-@\t\r]/.test(value) ? `'${value}` : String(value);
  return `"${text.replaceAll('"', '""')}"`;
}

export async function GET() {
  if (!(await allowedUser("admin"))) return new Response("Admins only", { status: 403 });
  const rows = await costsByCall();
  const lines = [
    ["Call ID", "File", "Recorded (UTC)", "Length (s)", "Audio sent (s)", "Tokens", "Transcription USD", "Speaker check USD", "Scoring USD", "Total USD", "Total INR", "INR per USD", "Last charged (UTC)"],
    ...rows.map((r) => [
      r.externalId ?? "",
      r.fileName,
      r.recordedAt?.toISOString() ?? "",
      Math.round(r.durationSec ?? 0),
      Math.round(r.audioSec),
      r.tokens,
      ...[r.transcription, r.check, r.scoring, r.total].map((usd) => usd.toFixed(5)),
      (r.total * INR_PER_USD).toFixed(2),
      INR_PER_USD,
      r.lastUsed.toISOString(),
    ]),
  ];
  // The BOM makes Excel read Hindi file names correctly.
  return new Response(`\uFEFF${lines.map((l) => l.map(cell).join(",")).join("\r\n")}\r\n`, {
    headers: { "content-type": "text/csv; charset=utf-8", "content-disposition": 'attachment; filename="call-costs.csv"', "cache-control": "private, no-store" },
  });
}
