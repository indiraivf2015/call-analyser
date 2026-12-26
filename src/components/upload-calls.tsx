"use client";

import { Upload, X } from "lucide-react";
import { useRouter } from "next/navigation";
import { useRef, useState, type DragEvent } from "react";
import { AUDIO_EXTENSIONS, audioExtension, MAX_UPLOAD_BYTES, MAX_UPLOAD_MB, type UploadResult } from "@/lib/audio-files";

type Item = { name: string; result: UploadResult | "waiting" | "uploading" };

async function send(file: File): Promise<UploadResult> {
  if (!audioExtension(file.name)) return { status: "rejected", reason: "Only MP3, WAV and M4A files are supported" };
  if (file.size > MAX_UPLOAD_BYTES) return { status: "rejected", reason: `Larger than ${MAX_UPLOAD_MB} MB` };
  if (file.size === 0) return { status: "rejected", reason: "The file is empty" };
  try {
    const response = await fetch("/api/calls/upload", {
      method: "POST",
      headers: { "content-type": "application/octet-stream", "x-file-name": encodeURIComponent(file.name) },
      body: file,
    });
    return (await response.json()) as UploadResult;
  } catch {
    return { status: "rejected", reason: "Upload failed. Is the app still running?" };
  }
}

function Outcome({ result }: { result: Item["result"] }) {
  if (result === "waiting") return <span className="text-muted">Waiting</span>;
  if (result === "uploading") return <span className="text-info">Uploading and checking…</span>;
  switch (result.status) {
    case "added":
      return (
        <span className="text-good">
          Added{result.mono && ". It has only one audio channel, so it cannot be analysed"}
        </span>
      );
    case "duplicate":
      return <span className="text-warn">Already there, skipped</span>;
    case "unreadable":
      return <span className="text-bad">Unreadable, not saved: {result.reason}</span>;
    case "rejected":
      return <span className="text-bad">Not saved: {result.reason}</span>;
  }
}

export function UploadCalls() {
  const router = useRouter();
  const dialog = useRef<HTMLDialogElement>(null);
  const input = useRef<HTMLInputElement>(null);
  const [items, setItems] = useState<Item[]>([]);
  const [busy, setBusy] = useState(false);
  const [dragging, setDragging] = useState(false);

  async function upload(files: File[]) {
    if (busy || files.length === 0) return;
    setBusy(true);
    setItems(files.map((f) => ({ name: f.name, result: "waiting" })));
    const update = (index: number, result: Item["result"]) =>
      setItems((all) => all.map((item, i) => (i === index ? { ...item, result } : item)));
    // One at a time, so a large batch does not swamp the laptop.
    for (const [i, file] of files.entries()) {
      update(i, "uploading");
      update(i, await send(file));
    }
    setBusy(false);
    router.refresh();
  }

  function onDrop(e: DragEvent) {
    e.preventDefault();
    setDragging(false);
    void upload(Array.from(e.dataTransfer.files));
  }

  const done = items.filter((i) => typeof i.result === "object").length;

  return (
    <>
      <button type="button" className="btn btn-primary" onClick={() => dialog.current?.showModal()}>
        <Upload className="size-4" aria-hidden /> {busy ? `Uploading ${done + 1} of ${items.length}` : "Upload recordings"}
      </button>
      <dialog ref={dialog} aria-labelledby="upload-title" className="m-auto w-full max-w-xl rounded-2xl bg-white p-6 text-ink">
        <div className="flex items-start justify-between gap-4">
          <h2 id="upload-title" className="text-lg font-semibold">
            Upload recordings
          </h2>
          <button type="button" aria-label="Close" className="rounded-lg p-1.5 text-muted hover:bg-soft" onClick={() => dialog.current?.close()}>
            <X className="size-5" aria-hidden />
          </button>
        </div>
        <div
          onDragOver={(e) => {
            e.preventDefault();
            setDragging(true);
          }}
          onDragLeave={() => setDragging(false)}
          onDrop={onDrop}
          className={`mt-4 rounded-xl border-2 border-dashed px-6 py-10 text-center ${dragging ? "border-brand bg-brand-soft" : "border-line bg-canvas"}`}
        >
          <p className="font-medium">Drop files here</p>
          <p className="mt-1 text-sm text-muted">MP3, WAV or M4A, up to {MAX_UPLOAD_MB} MB each</p>
          <button type="button" disabled={busy} onClick={() => input.current?.click()} className="btn btn-quiet mt-4">
            {busy ? `Uploading ${done + 1} of ${items.length}` : "Choose files"}
          </button>
          <input
            ref={input}
            type="file"
            multiple
            hidden
            accept={AUDIO_EXTENSIONS.join(",")}
            onChange={(e) => {
              const files = Array.from(e.target.files ?? []);
              e.target.value = ""; // lets the same file be chosen again
              void upload(files);
            }}
          />
        </div>
        {items.length > 0 && (
          <ul aria-live="polite" className="mt-4 max-h-64 divide-y divide-line overflow-y-auto text-sm">
            {items.map((item, i) => (
              <li key={i} className="py-2">
                <span className="block break-all">{item.name}</span>
                <Outcome result={item.result} />
              </li>
            ))}
          </ul>
        )}
        <p className="mt-4 text-sm text-muted">Uploading is free. Nothing goes to OpenAI until you press Analyse call.</p>
      </dialog>
    </>
  );
}
