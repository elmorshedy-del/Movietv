export interface MovieFileInfo {
  container: "mp4" | "mkv" | "other";
  /** Four-letter names from inside the file, such as "avc1" or "mp4a". */
  codecs: string[];
}

const MAX_INDEX_BYTES = 64 * 1024 * 1024;
const PICTURE_NOT_EVERYWHERE = new Set(["hvc1", "hev1", "dvh1", "dvhe", "av01", "vp09"]);
const SOUND_NOT_EVERYWHERE = new Set(["ac-3", "ec-3", "dtsc", "dtse", "dtsh", "mlpa"]);

async function bytes(file: Blob, start: number, end: number): Promise<DataView> {
  return new DataView(await file.slice(start, end).arrayBuffer());
}

function text(view: DataView, offset: number): string {
  if (offset + 4 > view.byteLength) return "";
  return String.fromCharCode(...[0, 1, 2, 3].map((i) => view.getUint8(offset + i)));
}

function findCodecs(index: DataView): string[] {
  const found = new Set<string>();
  // Each track lists its format right after an "stsd" (sample description) tag.
  for (let at = 0; at + 20 <= index.byteLength; at += 1) {
    if (index.getUint32(at) === 0x73747364) found.add(text(index, at + 16));
  }
  return [...found];
}

/** Looks inside the file's own index; the movie itself is never read. */
export async function inspectMovieFile(file: Blob): Promise<MovieFileInfo> {
  const head = await bytes(file, 0, 16);
  if (head.byteLength >= 4 && head.getUint32(0) === 0x1a45dfa3) {
    return { container: "mkv", codecs: [] };
  }
  if (text(head, 4) !== "ftyp") return { container: "other", codecs: [] };

  let offset = 0;
  while (offset + 8 <= file.size) {
    const box = await bytes(file, offset, offset + 16);
    let size = box.getUint32(0);
    if (size === 1 && box.byteLength >= 16) size = Number(box.getBigUint64(8));
    else if (size === 0) size = file.size - offset;
    if (size < 8) break;
    if (text(box, 4) === "moov") {
      if (size > MAX_INDEX_BYTES) break;
      return {
        container: "mp4",
        codecs: findCodecs(await bytes(file, offset, offset + size)),
      };
    }
    offset += size;
  }
  return { container: "mp4", codecs: [] };
}

/** Plain-language reasons this movie may not work on the other person's device. */
export function describeFileProblems(info: MovieFileInfo): {
  blocking: string | null;
  warnings: string[];
} {
  if (info.container !== "mp4") {
    return {
      blocking:
        info.container === "mkv"
          ? "This is an MKV file, and phones can't play those in a browser. Convert it to MP4 first: the free app HandBrake does it with its “Fast 1080p30” preset."
          : "This doesn't look like an MP4 movie. Convert it to MP4 first, for example with the free app HandBrake.",
      warnings: [],
    };
  }
  const warnings: string[] = [];
  if (info.codecs.some((codec) => PICTURE_NOT_EVERYWHERE.has(codec))) {
    warnings.push(
      "The picture uses a newer format that some phones and computers can't show.",
    );
  }
  if (info.codecs.some((codec) => SOUND_NOT_EVERYWHERE.has(codec))) {
    warnings.push("The sound uses a cinema format that is silent in many browsers.");
  }
  return { blocking: null, warnings };
}

/** "The.Long.Night.2024.1080p.WEB-DL.mp4" -> "The Long Night (2024)" */
export function titleFromFileName(fileName: string): string {
  const name = fileName
    .replace(/\.[a-z0-9]{2,4}$/i, "")
    .replace(/[._]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  const year = /^(.+?)[\s([]+((?:19|20)\d{2})(?=$|[\s)\]])/.exec(name);
  if (year) return `${year[1]!.trim()} (${year[2]})`;
  const quality = /^(.+?)\s+(?:480p|720p|1080p|2160p|4k|web|bluray|brrip|hdrip|x26[45])\b/i.exec(name);
  return (quality?.[1] ?? name) || fileName;
}
