"use client";

import { Play } from "lucide-react";
import { createContext, useContext, useMemo, useRef, useState, type ReactNode } from "react";
import { formatDuration } from "@/lib/format";

const PlayFrom = createContext<(seconds: number) => void>(() => {});
const CurrentTime = createContext(-1);

export const useCurrentTime = () => useContext(CurrentTime);

/** Keeps one audio player at the bottom of the page, so any quote or transcript line inside can start it. */
export function CallPlayer({ audioUrl, children }: { audioUrl: string; children: ReactNode }) {
  const audio = useRef<HTMLAudioElement>(null);
  const [time, setTime] = useState(-1);
  const [failed, setFailed] = useState(false);
  const playFrom = useMemo(
    () => (seconds: number) => {
      if (!audio.current) return;
      audio.current.currentTime = seconds;
      void audio.current.play().catch(() => {}); // the error handler below tells the user
    },
    [],
  );
  return (
    <PlayFrom value={playFrom}>
      <CurrentTime value={time}>
        {children}
        <div className="sticky bottom-4 z-20 mt-6 rounded-2xl border border-line bg-white p-2 shadow-lg shadow-side/10">
          {failed && <p role="alert" className="px-3 py-1 text-sm text-bad">The audio could not be loaded. The file may be missing, or you may need to sign in again.</p>}
          <audio
            ref={audio}
            controls
            preload="metadata"
            src={audioUrl}
            onTimeUpdate={(e) => setTime(e.currentTarget.currentTime)}
            onError={() => setFailed(true)}
            className="h-11 w-full"
          />
        </div>
      </CurrentTime>
    </PlayFrom>
  );
}

export function PlayButton({ seconds }: { seconds: number }) {
  const playFrom = useContext(PlayFrom);
  return (
    <button
      type="button"
      onClick={() => playFrom(seconds)}
      aria-label={`Play from ${formatDuration(seconds)}`}
      className="inline-flex h-6 shrink-0 items-center gap-1 rounded-full bg-brand-soft px-2 text-xs font-medium tabular-nums text-brand-dark hover:bg-brand hover:text-white"
    >
      <Play className="size-3 fill-current" aria-hidden />
      {formatDuration(seconds)}
    </button>
  );
}
