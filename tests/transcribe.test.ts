import { describe, expect, it } from "vitest";
import { clipToWav, findSpeech, frameLevels, MAX_CLIP_SEC, SAMPLE_RATE, toClips } from "../src/lib/audio-clips";
import { isUncertain } from "../src/lib/confidence";
import { parseRange } from "../src/lib/range";

function audio(totalSec: number, loud: Array<[number, number]>): Int16Array {
  const pcm = new Int16Array(totalSec * SAMPLE_RATE);
  for (const [a, b] of loud) {
    for (let i = a * SAMPLE_RATE; i < b * SAMPLE_RATE; i++) pcm[i] = Math.round(8000 * Math.sin(i / 5));
  }
  return pcm;
}

describe("clips", () => {
  it("finds speech and removes long silence", () => {
    const pcm = audio(60, [[5, 8], [40, 43]]);
    const regions = findSpeech(frameLevels(pcm));
    expect(regions).toHaveLength(2);
    expect(regions[0]!.start).toBeCloseTo(4.8, 1);
    expect(regions[1]!.end).toBeCloseTo(43.2, 1);
    expect(toClips(regions)).toHaveLength(2);
    expect(clipToWav(pcm, regions[0]!).length).toBeCloseTo(44 + 3.4 * SAMPLE_RATE * 2, -4);
  });
  it("splits long speech without losing or repeating any", () => {
    const regions = findSpeech(frameLevels(audio(100, [[0, 100]])));
    expect(regions.every((r) => r.end - r.start <= MAX_CLIP_SEC + 0.01)).toBe(true);
    for (let i = 1; i < regions.length; i++) expect(regions[i]!.start).toBe(regions[i - 1]!.end);
    expect(regions.at(-1)!.end).toBeCloseTo(100, 1);
  });
  it("joins speech over short pauses only, within the length limit", () => {
    expect(toClips([{ start: 0, end: 5 }, { start: 6, end: 9 }, { start: 12, end: 14 }])).toEqual([{ start: 0, end: 9 }, { start: 12, end: 14 }]);
    expect(toClips([{ start: 0, end: 20 }, { start: 21, end: 40 }])).toHaveLength(2);
  });
  it("ignores a constant background hum", () => {
    const pcm = audio(60, [[20, 25]]);
    for (let i = 0; i < pcm.length; i++) if (!pcm[i]) pcm[i] = i % 2 ? 450 : -450; // about -37 dB
    const regions = findSpeech(frameLevels(pcm));
    expect(regions).toHaveLength(1);
    expect(regions[0]!.end - regions[0]!.start).toBeCloseTo(5.4, 1);
  });
  it("returns nothing for silence", () => {
    expect(toClips(findSpeech(frameLevels(audio(10, []))))).toEqual([]);
  });
});

it("flags low confidence and looping, but not ordinary Hindi", () => {
  const hindi = "जी मैम आपका अपॉइंटमेंट कल सुबह ग्यारह बजे के लिए बुक हो गया है आप समय पर आ जाइए";
  expect(isUncertain(hindi, [-0.05, -0.1])).toBe(false);
  expect(isUncertain(hindi, [-0.9, -0.5])).toBe(true);
  expect(isUncertain("okay thank you ".repeat(6), [-0.01])).toBe(true);
});

it("parses byte ranges", () => {
  expect(parseRange(null, 100)).toBeNull();
  expect(parseRange("bytes=10-", 100)).toEqual({ start: 10, end: 99 });
  expect(parseRange("bytes=0-500", 100)).toEqual({ start: 0, end: 99 });
  expect(parseRange("bytes=-20", 100)).toEqual({ start: 80, end: 99 });
  expect(parseRange("bytes=100-", 100)).toBe("invalid");
});
