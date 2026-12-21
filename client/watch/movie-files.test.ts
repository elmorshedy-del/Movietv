import { describe, expect, it } from "vitest";
import { describeFileProblems, inspectMovieFile, titleFromFileName } from "./mp4";
import { decodeSubtitleFile, toWebVtt } from "./subtitles";
import { correctDrift } from "./sync";

function box(type: string, ...content: Uint8Array[]): Uint8Array {
  const size = 8 + content.reduce((total, part) => total + part.length, 0);
  const out = new Uint8Array(size);
  new DataView(out.buffer).setUint32(0, size);
  out.set(new TextEncoder().encode(type), 4);
  let at = 8;
  for (const part of content) {
    out.set(part, at);
    at += part.length;
  }
  return out;
}
const sample = (codec: string) =>
  box("trak", box("stsd", new Uint8Array(8), box(codec, new Uint8Array(20))));
const file = (...parts: Uint8Array[]) => new Blob(parts as BlobPart[]);

describe("movie files", () => {
  it("reads the formats inside an MP4, wherever its index is", async () => {
    const info = await inspectMovieFile(
      file(
        box("ftyp", new Uint8Array(8)),
        box("mdat", new Uint8Array(5_000)),
        box("moov", sample("hvc1"), sample("ec-3")),
      ),
    );
    expect(info).toEqual({ container: "mp4", codecs: ["hvc1", "ec-3"] });
    expect(describeFileProblems(info).warnings).toHaveLength(2);
    expect(
      describeFileProblems({ container: "mp4", codecs: ["avc1", "mp4a"] }),
    ).toEqual({ blocking: null, warnings: [] });
  });

  it("refuses MKV with advice", async () => {
    const info = await inspectMovieFile(
      file(new Uint8Array([0x1a, 0x45, 0xdf, 0xa3, 0, 0, 0, 0])),
    );
    expect(describeFileProblems(info).blocking).toContain("HandBrake");
  });

  it("makes readable titles", () => {
    expect(titleFromFileName("The.Long.Night.2024.1080p.WEB-DL.mp4")).toBe("The Long Night (2024)");
    expect(titleFromFileName("2012.2009.BluRay.mp4")).toBe("2012 (2009)");
    expect(titleFromFileName("Amélie 1080p.mp4")).toBe("Amélie");
    expect(titleFromFileName("our video.mp4")).toBe("our video");
  });
});

describe("subtitles", () => {
  it("reads old Arabic files that are not Unicode", () => {
    const bytes = new Uint8Array([0xe3, 0xd1, 0xcd, 0xc8, 0xc7]);
    expect(decodeSubtitleFile(bytes.buffer, "ar")).toBe("مرحبا");
  });

  it("turns srt into vtt, dropping numbers and styling codes", () => {
    const srt = "\uFEFF1\r\n00:00:01,000 --> 00:00:02,500\r\n{\\an8}Hi\r\nthere\r\n\r\n2\r\n1:00:03,5 --> 1:00:04,000\r\n<font color=red>Bye</font>\r\n";
    expect(toWebVtt(srt)).toBe(
      "WEBVTT\n\n00:00:01.000 --> 00:00:02.500\nHi\nthere\n\n01:00:03.500 --> 01:00:04.000\nBye\n",
    );
    expect(() => toWebVtt("not subtitles")).toThrow();
  });
});

describe("staying in sync", () => {
  it("ignores tiny gaps, nudges small ones and jumps big ones", () => {
    expect(correctDrift(0.05, false)).toEqual({ kind: "none", rate: 1 });
    expect(correctDrift(0.05, true).kind).toBe("nudge");
    expect(correctDrift(0.5, false).rate).toBeLessThan(1);
    expect(correctDrift(-0.5, false).rate).toBeGreaterThan(1);
    expect(correctDrift(-3, false)).toEqual({ kind: "jump", rate: 1 });
  });
});
