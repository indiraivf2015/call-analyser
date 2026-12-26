import { eq } from "drizzle-orm";
import { z } from "zod";
import { getDb } from "@/db";
import { calls } from "@/db/schema";
import { allowedUser } from "@/lib/auth";
import { safeMessage } from "@/lib/errors";
import { parseRange } from "@/lib/range";
import { contentType, readRecording } from "@/lib/storage";

export async function GET(request: Request, { params }: { params: Promise<{ id: string }> }) {
  if (!(await allowedUser("viewer"))) return new Response("Sign in first", { status: 401 });
  const id = z.uuid().safeParse((await params).id);
  if (!id.success) return new Response("Not found", { status: 404 });
  const [call] = await getDb().select().from(calls).where(eq(calls.id, id.data));
  if (!call) return new Response("Not found", { status: 404 });

  // Browsers need range support to jump around in the audio.
  const range = parseRange(request.headers.get("range"), call.sizeBytes);
  if (range === "invalid") {
    return new Response(null, { status: 416, headers: { "content-range": `bytes */${call.sizeBytes}` } });
  }
  const { start, end } = range ?? { start: 0, end: call.sizeBytes - 1 };
  const headers: Record<string, string> = {
    "content-type": contentType(call.filePath),
    "content-length": String(end - start + 1),
    "accept-ranges": "bytes",
    "cache-control": "private, no-store",
  };
  if (range) headers["content-range"] = `bytes ${start}-${end}/${call.sizeBytes}`;
  try {
    const body = await readRecording(call.filePath, { start, end }, request.signal);
    if (!body) return new Response("The audio file is missing", { status: 404 });
    return new Response(body, { status: range ? 206 : 200, headers });
  } catch (e) {
    if (!request.signal.aborted) console.error("Could not read audio from storage:", safeMessage(e));
    return new Response("Could not reach the audio storage", { status: 502 });
  }
}
