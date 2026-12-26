"use client";

import { useState, useTransition } from "react";
import { setAgentChannel } from "@/app/(app)/calls/[id]/actions";
import { formatEstimate } from "@/lib/format";
import { SCORING_USD } from "@/lib/prices";

type Props = { callId: string; channel: number | null; confirmed: boolean; scored: boolean; disabled: boolean };

export function AgentSide({ callId, channel, confirmed, scored, disabled }: Props) {
  const [pending, start] = useTransition();
  const [error, setError] = useState<string>();

  function choose(next: number) {
    const losesScore = scored && next !== channel;
    if (losesScore && !window.confirm(`The wrong person was scored, so this call will be scored again. It starts by itself and costs ${formatEstimate(SCORING_USD)}. Switch?`)) return;
    start(async () => {
      const result = await setAgentChannel(callId, next).catch(() => ({ error: "Could not save. Reload and try again." }));
      setError(result.error);
    });
  }

  return (
    <div className="mt-2 flex flex-wrap items-center gap-2 text-sm">
      <span className="text-muted">Agent side</span>
      <span className="inline-flex rounded-lg border border-line p-0.5">
        {[0, 1].map((side) => (
          <button
            key={side}
            type="button"
            disabled={disabled || pending}
            aria-pressed={side === channel}
            onClick={() => choose(side)}
            className={`rounded-md px-2.5 py-1 ${side === channel ? "bg-brand font-medium text-white" : "text-muted hover:bg-soft"}`}
          >
            {side === 0 ? "Left" : "Right"}
          </button>
        ))}
      </span>
      <span className="text-muted">{channel === null ? `Not known. Pick one to finish, ${formatEstimate(SCORING_USD)}` : confirmed ? "Confirmed" : disabled ? "AI guess" : "AI guess, click to confirm"}</span>
      {error && <span role="alert" className="text-bad">{error}</span>}
    </div>
  );
}
