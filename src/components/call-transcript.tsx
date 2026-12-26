"use client";

import { useEffect, useRef } from "react";
import { PlayButton, useCurrentTime } from "./call-player";

type Line = { id: number; channel: number; startSec: number; endSec: number; text: string; uncertain: boolean };
type Props = { lines: Line[]; agentChannel: number | null; stereo: boolean };

export function CallTranscript({ lines, agentChannel, stereo }: Props) {
  const time = useCurrentTime();
  const box = useRef<HTMLOListElement>(null);
  const isPlaying = (l: Line) => time >= l.startSec && time < l.endSec;
  const current = lines.find(isPlaying)?.id;

  // Follow the audio inside the transcript box only, without moving the page.
  useEffect(() => {
    const line = current === undefined ? null : box.current?.querySelector<HTMLElement>(`[data-line="${current}"]`);
    if (line && box.current) box.current.scrollTo({ top: line.offsetTop - box.current.clientHeight / 3, behavior: "smooth" });
  }, [current]);

  function speaker(channel: number): string {
    if (!stereo) return "Speaker";
    if (agentChannel === null) return channel === 0 ? "Left" : "Right";
    return channel === agentChannel ? "Agent" : "Customer";
  }

  return (
    <ol ref={box} tabIndex={0} aria-label="Transcript" className="relative max-h-[70vh] flex-1 space-y-3 overflow-y-auto p-4 text-sm xl:max-h-none">
      {lines.map((l) => {
        const agent = stereo && l.channel === (agentChannel ?? 0);
        return (
          <li key={l.id} data-line={l.id} data-playing={isPlaying(l) || undefined} className={agent ? "mr-6" : "ml-6"}>
            <p className="mb-1 flex items-center gap-2 text-xs text-muted">
              <PlayButton seconds={l.startSec} />
              <span className="font-medium text-ink">{speaker(l.channel)}</span>
              {l.uncertain && <span className="text-warn">may be misheard</span>}
            </p>
            <p
              className={`rounded-xl px-3 py-2 leading-6 ${agent ? "rounded-tl-sm bg-brand-soft" : "rounded-tr-sm bg-soft"} ${
                isPlaying(l) ? "ring-2 ring-brand" : ""
              }`}
            >
              {l.text}
            </p>
          </li>
        );
      })}
    </ol>
  );
}
