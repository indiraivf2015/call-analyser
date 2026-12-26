import { describe, expect, it } from "vitest";
import { audioExtension } from "../src/lib/audio-files";
import { cleanFileName, isLocalRequest } from "../src/lib/upload";

it("accepts supported audio extensions in any case", () => {
  expect(audioExtension("a.mp3.bin.MP3")).toBe(".mp3");
  expect(audioExtension("a.m4a")).toBe(".m4a");
  expect(audioExtension("a.mp3.exe")).toBeNull();
});

it("strips folders and control characters from names", () => {
  expect(cleanFileName("..\\..\\evil/कॉल\n1.mp3")).toBe("कॉल1.mp3");
});

describe("isLocalRequest", () => {
  const check = (host: string, origin?: string) =>
    isLocalRequest(new Headers(origin ? { host, origin } : { host }));
  it("allows our own page", () => {
    expect(check("127.0.0.1:3000", "http://127.0.0.1:3000")).toBe(true);
    expect(check("localhost:3000", "http://localhost:3000")).toBe(true);
  });
  it("blocks other sites, other ports, rebinding and missing origins", () => {
    expect(check("127.0.0.1:3000", "https://evil.example")).toBe(false);
    expect(check("127.0.0.1:3000", "http://127.0.0.1:4000")).toBe(false);
    expect(check("evil.example:3000", "http://evil.example:3000")).toBe(false);
    expect(check("127.0.0.1:3000")).toBe(false);
  });
});
