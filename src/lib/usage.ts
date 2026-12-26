import type { Db } from "../db";
import { usageEvents } from "../db/schema";
import { safeMessage } from "./errors";
import { costOf, type Usage } from "./prices";

export type RunOptions = {
  userId?: string | null;
  /** The caller knows no one else is working on this call, so an unfinished earlier run can be replaced at once. */
  takeOver?: boolean;
};
export type Track = (usage: Usage & { kind: "transcription" | "check" | "scoring" }) => Promise<void>;

/** Records what each AI step used. A failed write is logged, so it never loses the paid result. */
export function usageTracker(db: Db, callId: string, userId: string | null): Track {
  return async (usage) => {
    if (!usage.audioSec && !usage.inputTokens) return;
    try {
      await db.insert(usageEvents).values({ callId, userId, ...usage, costUsd: costOf(usage) });
    } catch (e) {
      console.error("Could not record AI usage:", safeMessage(e));
    }
  };
}

type OpenAIUsage = { prompt_tokens: number; completion_tokens: number; prompt_tokens_details?: { cached_tokens?: number } };

export function tokensOf(usage: OpenAIUsage | undefined) {
  return {
    inputTokens: usage?.prompt_tokens ?? 0,
    cachedTokens: usage?.prompt_tokens_details?.cached_tokens ?? 0,
    outputTokens: usage?.completion_tokens ?? 0,
  };
}
