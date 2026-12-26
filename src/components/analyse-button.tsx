"use client";

import { Loader2, Sparkles } from "lucide-react";
import { useState, useTransition } from "react";
import { analyse } from "@/app/(app)/calls/actions";
import { formatEstimate } from "@/lib/format";
import { estimateUsd } from "@/lib/prices";

type Props = { callId: string; durationSec: number; transcribed: boolean; retry: boolean; large?: boolean };

export function AnalyseButton({ callId, durationSec, transcribed, retry, large }: Props) {
  const [pending, start] = useTransition();
  const [error, setError] = useState<string>();
  const cost = formatEstimate(estimateUsd(durationSec, transcribed));
  return (
    <span className="inline-flex flex-col items-start gap-1">
      <button
        type="button"
        disabled={pending}
        title={`Sends this call to OpenAI, ${cost}`}
        onClick={() =>
          start(async () => {
            const result = await analyse(callId).catch(() => ({ error: "Could not start. Reload and try again." }));
            setError(result?.error);
          })
        }
        className={`btn ${large ? "btn-primary" : "btn-quiet"}`}
      >
        {pending ? <Loader2 className="size-4 animate-spin" aria-hidden /> : <Sparkles className="size-4" aria-hidden />}
        {retry ? "Try again" : "Analyse call"}
        <span className="font-normal opacity-80">{cost}</span>
      </button>
      {error && <span role="alert" className="text-xs text-bad">{error}</span>}
    </span>
  );
}
