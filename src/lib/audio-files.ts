// Shared by the browser and the server, so keep this free of Node imports.
export const AUDIO_EXTENSIONS = [".mp3", ".wav", ".m4a"] as const;
export const MAX_UPLOAD_MB = 200;
export const MAX_UPLOAD_BYTES = MAX_UPLOAD_MB * 1024 * 1024;

export function audioExtension(fileName: string): string | null {
  const lower = fileName.toLowerCase();
  return AUDIO_EXTENSIONS.find((ext) => lower.endsWith(ext)) ?? null;
}

export type UploadResult =
  | { status: "added"; mono: boolean }
  | { status: "duplicate" }
  | { status: "unreadable"; reason: string }
  | { status: "rejected"; reason: string };
