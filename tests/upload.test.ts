import { describe, expect, it } from "vitest";
import { audioExtension } from "../src/lib/audio-files";
import { cleanFileName, isOwnRequest } from "../src/lib/upload";

it("accepts supported audio extensions in any case", () => {
  expect(audioExtension("a.mp3.bin.MP3")).toBe(".mp3");
  expect(audioExtension("a.m4a")).toBe(".m4a");
  expect(audioExtension("a.mp3.exe")).toBeNull();
});

it("strips folders and control characters from names", () => {
  expect(cleanFileName("..\\..\\evil/कॉल\n1.mp3")).toBe("कॉल1.mp3");
});

describe("isOwnRequest", () => {
  const check = (host: string, origin?: string) =>
    isOwnRequest(new Headers(origin ? { host, origin } : { host }));
  it("allows our own page", () => {
    expect(check("127.0.0.1:3000", "http://127.0.0.1:3000")).toBe(true);
    expect(check("localhost:3000", "http://localhost:3000")).toBe(true);
  });
  it("allows our own domain over HTTPS only", () => {
    expect(check("uatpathology.indiraivf.in", "https://uatpathology.indiraivf.in")).toBe(true);
    expect(check("uatpathology.indiraivf.in", "http://uatpathology.indiraivf.in")).toBe(false);
    expect(check("uatpathology.indiraivf.in", "https://evil.example")).toBe(false);
    expect(check("uatpathology.indiraivf.in")).toBe(false);
    expect(check("uatpathology.indiraivf.in.evil.example", "https://uatpathology.indiraivf.in.evil.example")).toBe(false);
  });
  it("blocks other sites, other ports, rebinding and missing origins", () => {
    expect(check("127.0.0.1:3000", "https://evil.example")).toBe(false);
    expect(check("127.0.0.1:3000", "http://127.0.0.1:4000")).toBe(false);
    expect(check("evil.example:3000", "http://evil.example:3000")).toBe(false);
    expect(check("127.0.0.1:3000")).toBe(false);
  });
});
