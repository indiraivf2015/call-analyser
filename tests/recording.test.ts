import { describe, expect, it } from "vitest";
import { readDbEnv } from "../src/lib/env";
import { formatDuration } from "../src/lib/format";
import { interpretProbe, parseFileName } from "../src/lib/recording";

describe("parseFileName", () => {
  it("reads the call ID and UTC time", () => {
    const r = parseFileName("ABC123_2026-12-23_02-38-49-95A7DEB2-1068961E-00000001.mp3.bin.mp3");
    expect(r.externalId).toBe("ABC123");
    expect(r.recordedAt?.toISOString()).toBe("2026-12-23T02:38:49.000Z");
  });
  it("accepts other names without inventing data", () => {
    expect(parseFileName("call.mp3")).toEqual({ externalId: null, recordedAt: null });
  });
  it("rejects impossible dates", () => {
    expect(parseFileName("ABC_2026-02-30_10-00-00-x.mp3").recordedAt).toBeNull();
  });
});

describe("interpretProbe", () => {
  const good = JSON.stringify({
    streams: [{ codec_type: "audio", sample_rate: "16000", channels: 2 }],
    format: { duration: "90.5" },
  });
  it("accepts clean audio", () => {
    expect(interpretProbe(good, "")).toEqual({ ok: true, durationSec: 90.5, sampleRate: 16000, channels: 2 });
  });
  it("rejects audio with decode errors", () => {
    expect(interpretProbe(good, "[mp3float @ 00a] Header missing")).toEqual({
      ok: false,
      reason: "Damaged audio: Header missing",
    });
  });
  it("rejects files with no usable stream", () => {
    expect(interpretProbe('{"streams":[{"codec_type":"audio","sample_rate":"0","channels":0}]}', "").ok).toBe(false);
    expect(interpretProbe("", "").ok).toBe(false);
  });
});

describe("readDbEnv", () => {
  const base = { DB_HOST: "localhost", DB_PORT: "5432", DB_USERNAME: "u", DB_DATABASE: "d" };
  it("requires a password over TLS", () => {
    expect(() => readDbEnv({ ...base, DB_PASSWORD: "" })).toThrow(/DB_PASSWORD/);
  });
  it("accepts complete settings", () => {
    expect(readDbEnv({ ...base, DB_PASSWORD: "x" }).DB_PORT).toBe(5432);
  });
});

it("formats durations, rounding across the minute", () => {
  expect(formatDuration(119.7)).toBe("2:00");
  expect(formatDuration(null)).toBe("-");
});
