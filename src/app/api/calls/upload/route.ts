import { Readable } from "node:stream";
import type { ReadableStream } from "node:stream/web";
import { allowedUser } from "@/lib/auth";
import { getDb } from "@/db";
import type { UploadResult } from "@/lib/audio-files";
import { safeMessage } from "@/lib/errors";
import { isLocalRequest, saveUpload } from "@/lib/upload";

const reply = (result: UploadResult, status = 200) => Response.json(result, { status });

/** One file per request: the raw audio as the body, its name URL-encoded in x-file-name. */
export async function POST(request: Request) {
  if (!isLocalRequest(request.headers)) {
    return reply({ status: "rejected", reason: "Uploads are only allowed from this app" }, 403);
  }
  if (!(await allowedUser("auditor"))) {
    return reply({ status: "rejected", reason: "You are not allowed to upload. Sign in again or ask an admin" }, 403);
  }
  let name: string;
  try {
    name = decodeURIComponent(request.headers.get("x-file-name") ?? "");
  } catch {
    return reply({ status: "rejected", reason: "Invalid file name" }, 400);
  }
  if (!name || !request.body) return reply({ status: "rejected", reason: "No file received" }, 400);

  try {
    const body = Readable.fromWeb(request.body as ReadableStream);
    return reply(await saveUpload(getDb(), { name, body }));
  } catch (e) {
    console.error("Upload failed:", safeMessage(e));
    return reply({ status: "rejected", reason: "Could not save the file. The terminal shows the error." }, 500);
  }
}
