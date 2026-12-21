export const SUBTITLE_LANGUAGES = [
  { code: "ar", label: "العربية" },
  { code: "fr", label: "Français" },
  { code: "en", label: "English" },
] as const;

/**
 * Older Arabic subtitle files are rarely saved as Unicode, and read as
 * gibberish unless opened with the encoding they were made with.
 */
export function decodeSubtitleFile(data: ArrayBuffer, language: string): string {
  const head = new Uint8Array(data.slice(0, 2));
  if (head[0] === 0xff && head[1] === 0xfe) return new TextDecoder("utf-16le").decode(data);
  if (head[0] === 0xfe && head[1] === 0xff) return new TextDecoder("utf-16be").decode(data);
  try {
    return new TextDecoder("utf-8", { fatal: true }).decode(data);
  } catch {
    return new TextDecoder(language === "ar" ? "windows-1256" : "windows-1252").decode(data);
  }
}

const TIMING =
  /^\s*(?:(\d{1,3}):)?(\d{1,2}):(\d{2})[.,](\d{1,3})\s*-->\s*(?:(\d{1,3}):)?(\d{1,2}):(\d{2})[.,](\d{1,3})/;

function stamp(hours: string | undefined, minutes: string, seconds: string, ms: string) {
  return `${(hours ?? "0").padStart(2, "0")}:${minutes.padStart(2, "0")}:${seconds}.${ms.padEnd(3, "0")}`;
}

/** Turns an .srt (or .vtt) file into the format browsers understand. */
export function toWebVtt(source: string): string {
  const body = source.replace(/^\uFEFF/, "").replace(/\r\n?/g, "\n");
  if (body.startsWith("WEBVTT")) return body;

  const cues: string[] = [];
  let current: string[] | null = null;
  const finish = () => {
    if (current && current.length > 1) cues.push(current.join("\n"));
    current = null;
  };
  for (const line of body.split("\n")) {
    const timing = TIMING.exec(line);
    if (timing) {
      finish();
      const [, h1, m1, s1, f1, h2, m2, s2, f2] = timing;
      current = [`${stamp(h1, m1!, s1!, f1!)} --> ${stamp(h2, m2!, s2!, f2!)}`];
    } else if (line.trim() === "") {
      finish();
    } else if (current) {
      // Drop styling codes such as {\an8} or <font ...> that would show as text.
      current.push(line.replace(/\{\\[^}]*\}/g, "").replace(/<\/?font[^>]*>/gi, ""));
    }
  }
  finish();
  if (cues.length === 0) throw new Error("No subtitles were found in that file.");
  return `WEBVTT\n\n${cues.join("\n\n")}\n`;
}
