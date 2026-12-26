"use server";

import { eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { getDb } from "@/db";
import { calls } from "@/db/schema";
import { allowedUser } from "@/lib/auth";
import { safeMessage } from "@/lib/errors";
import { startAnalysis } from "@/lib/jobs";

export async function analyse(callId: string): Promise<{ error?: string }> {
  const user = await allowedUser("auditor");
  if (!user) return { error: "You are not allowed to analyse calls" };
  const id = z.uuid().parse(callId);
  try {
    const [call] = await getDb().select({ status: calls.status, channels: calls.channels }).from(calls).where(eq(calls.id, id));
    if (call?.status !== "ready") return { error: "This recording cannot be analysed" };
    // Stop before paying for a transcript that could never be scored.
    if (call.channels !== 2) return { error: "This recording has one audio channel, so the agent cannot be told apart from the customer" };
    await startAnalysis(id, user.id);
  } catch (e) {
    console.error("Could not start the analysis:", safeMessage(e));
    return { error: "Could not reach the database. Check the tunnel." };
  }
  revalidatePath("/", "layout");
  return {};
}
