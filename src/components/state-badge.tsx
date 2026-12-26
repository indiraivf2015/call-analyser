import { AlertTriangle, Check, Loader2, X } from "lucide-react";
import { CALL_STATES, type CallState } from "@/lib/call-state";
import { Badge } from "./ui";

export function StateBadge({ state }: { state: CallState }) {
  const { label, tone } = CALL_STATES[state];
  const Icon = { good: Check, warn: AlertTriangle, bad: X, info: Loader2, neutral: null }[tone];
  return (
    <Badge tone={tone}>
      {Icon && <Icon className={`size-3.5 ${tone === "info" ? "animate-spin" : ""}`} aria-hidden />}
      {label}
    </Badge>
  );
}
