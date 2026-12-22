import { Readable } from "node:stream";
import { createGunzip } from "node:zlib";
import type { TvGuideEntry, TvProgramme } from "@shared/tv";

/**
 * "What's on now": reads published TV schedules (XMLTV files, refreshed daily
 * by their publisher) and answers what each of our channels is showing.
 *
 * A channel is only listed here when its schedule is known to describe the same
 * broadcast. Channels without one simply show no programme; never guess.
 */
const SOURCES = {
  ae: "epg_ripper_AE1.xml.gz",
  sa: "epg_ripper_SA2.xml.gz",
  uk: "epg_ripper_UK1.xml.gz",
  us: "epg_ripper_US2.xml.gz",
} as const;
type SourceId = keyof typeof SOURCES;

interface GuideChannel {
  source: SourceId;
  id: string;
  /** Some channels exist in several countries; match the feed actually playing. */
  feed?: RegExp;
}

const US = /\[us\]|\bus\b/i;
const UK = /\[uk\]|\|uk\||\buk\b/i;
const ABU_DHABI = /\bad\b/i;

const us = (id: string, feed?: RegExp): GuideChannel => ({ source: "us", id: `${id}.us2`, feed });
const uk = (id: string, feed?: RegExp): GuideChannel => ({ source: "uk", id: `${id}.uk`, feed });
const ae = (id: string, feed?: RegExp): GuideChannel => ({ source: "ae", id: `${id}.ae`, feed });
const sa = (id: string): GuideChannel => ({ source: "sa", id: `${id}.sa` });

export const GUIDE_CHANNELS: Record<string, GuideChannel[]> = {
  hbo: [us("HBO.East")],
  "hbo-signature": [us("HBO.Signature.HD")],
  showtime: [us("Paramount+.with.Showtime.HD")],
  "showtime-women": [us("Showtime.Women.HD")],
  "starz-cinema": [us("Starz.Cinema.HD")],
  "starz-comedy": [us("Starz.Comedy.HD")],
  "sky-cinema-premiere": [uk("SkyPremiereHD")],

  "abc-us": [us("ABC.National.Feed")],
  "nbc-us": [us("NBC.East.Stream")],
  "e-entertainment": [us("E!.Entertainment.Television.HD", US)],
  "amc-us": [us("AMC.HD")],
  "fx-us": [us("FX.HD")],
  "fxx-us": [us("FXX.HD")],
  "usa-network": [us("USA.Network.HD")],
  "freeform-us": [us("Freeform.HD")],
  "oxygen-us": [us("Oxygen.True.Crime.HD")],

  tlc: [us("TLC.HD.(US)", US), uk("TLC.HD", UK)],
  hgtv: [us("Home.and.Garden.Television.HD", US)],
  "food-network": [us("Food.Network.HD", US), uk("Food.Network", UK)],
  "cbc-sofra": [ae("CBC.Sofra")],

  discovery: [us("Discovery.Channel.HD", US)],
  "discovery-science": [us("Science.Channel.HD", US)],
  "discovery-id": [us("Investigation.Discovery.HD", US)],
  "nat-geo-wild": [us("National.Geographic.Wild.HD", US)],
  "nat-geo": [us("National.Geographic.HD", US), ae("Nat.Geo.Abu.Dhabi.HD", ABU_DHABI)],
  "animal-planet": [us("Animal.Planet.HD", US), uk("Animal.Planet", UK)],
  history: [us("History.HD", US)],
  "travel-channel": [us("The.Travel.Channel.HD", US)],

  "rotana-cinema-eg": [ae("en:.Rotana.Cinema.Egypt")],
  "rotana-classic": [ae("en:.Rotana.Classic")],
  "nile-cinema": [ae("Nile.Cinema")],
  "mbc-2": [ae("MBC.2")],
  "mbc-max": [sa("EN:.MBC.MAX")],
  "mbc-masr": [sa("EN:.MBC1.Masr")],
  "mbc-masr-2": [ae("MBC.Masr.2.HD")],
  "mbc-4": [ae("MBC.4")],
  dmc: [ae("DMC")],
  "dmc-drama": [ae("DMC.Drama")],
  "on-e": [ae("On.E.HD")],
  "on-drama": [ae("On.Drama")],
  "tunisia-national-1": [ae("Tunisia.Nat.1")],
};

const wantedBySource = new Map<SourceId, Set<string>>();
for (const { source, id } of Object.values(GUIDE_CHANNELS).flat()) {
  wantedBySource.set(source, (wantedBySource.get(source) ?? new Set()).add(id));
}

// Filler the publisher uses where it has nothing, plus the two placeholders the
// national ABC feed carries while local stations show their own programmes.
const NOT_A_PROGRAMME =
  /^(tv guide is not available|no (information|data|programme).*|to be announced|tba|paid programming|movie|off air|sign off|(live: )?abc ?n(ews )?l(ive)?\b.*|live: searched)$/i;

const ENTITIES: Record<string, string> = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'" };

function decodeText(value: string) {
  return value
    .replace(/&(?:#x([0-9a-f]+)|#(\d+)|(\w+));/gi, (whole, hex, decimal, name) => {
      if (name) return ENTITIES[name.toLowerCase()] ?? whole;
      const code = Number.parseInt(hex ?? decimal, hex ? 16 : 10);
      return code > 0 && code <= 0x10ffff ? String.fromCodePoint(code) : whole;
    })
    .replace(/\s+/g, " ")
    .trim();
}

/** XMLTV time, e.g. "20261221053500 +0100", as epoch milliseconds. */
export function parseXmltvTime(value: string | undefined): number {
  const match = value?.match(/^(\d{4})(\d\d)(\d\d)(\d\d)(\d\d)(\d\d)?\s*([+-])?(\d\d)?(\d\d)?/);
  if (!match) return Number.NaN;
  const [, year, month, day, hour, minute, second = "0", sign, offsetHours = "0", offsetMinutes = "0"] = match;
  const utc = Date.UTC(+year, +month - 1, +day, +hour, +minute, +second);
  const offset = (+offsetHours * 60 + +offsetMinutes) * 60_000;
  return sign === "-" ? utc + offset : utc - offset;
}

/** Hosts known to serve real programme artwork; others carry icons or broken links. */
const ARTWORK_HOSTS = new Set([
  "dtil.tmsimg.com",
  "images.metadata.sky.com",
  "mena-img-epg-cdn-lb.aws.playco.com",
  "shahid.mbc.net",
]);

function artworkAddress(value: string): string | undefined {
  if (!URL.canParse(value)) return undefined;
  const url = new URL(value);
  if (!ARTWORK_HOSTS.has(url.hostname)) return undefined;
  url.protocol = "https:";
  url.search = "";
  return url.toString();
}

/** Pulls out the wanted channels while the file streams, so it is never held whole. */
export async function readSchedule(
  chunks: AsyncIterable<Uint8Array>,
  wanted: ReadonlySet<string>,
  now = Date.now(),
): Promise<Map<string, TvProgramme[]>> {
  const schedule = new Map<string, TvProgramme[]>();
  const decoder = new TextDecoder();
  let text = "";

  for await (const chunk of chunks) {
    text += decoder.decode(chunk, { stream: true });
    let position = 0;
    for (;;) {
      const start = text.indexOf("<programme", position);
      if (start < 0) {
        // Keep enough to recognise a tag split across two chunks.
        position = Math.max(position, text.length - "<programme".length);
        break;
      }
      const end = text.indexOf("</programme>", start);
      if (end < 0) {
        position = start;
        break;
      }
      const block = text.slice(start, end);
      position = end + "</programme>".length;

      const tag = block.slice(0, block.indexOf(">"));
      const channel = decodeText(tag.match(/\bchannel="([^"]*)"/)?.[1] ?? "");
      if (!wanted.has(channel)) continue;
      const startsAt = parseXmltvTime(tag.match(/\bstart="([^"]*)"/)?.[1]);
      const endsAt = parseXmltvTime(tag.match(/\bstop="([^"]*)"/)?.[1]);
      const read = (tagName: string) =>
        decodeText(block.match(new RegExp(`<${tagName}[^>]*>([^<]*)`))?.[1] ?? "");
      const title = read("title").replace(/^live: /i, "");
      if (!title || !(endsAt > startsAt) || endsAt <= now) continue;

      const programme: TvProgramme = { title, startsAt, endsAt };
      const episode = decodeText(block.match(/<episode-num system="onscreen">([^<]*)/)?.[1] ?? "");
      const description = read("desc");
      const image = artworkAddress(decodeText(block.match(/<icon src="([^"]*)"/)?.[1] ?? ""));
      if (episode) programme.episode = episode;
      if (description) programme.description = description;
      if (image) programme.image = image;

      const programmes = schedule.get(channel);
      if (programmes) programmes.push(programme);
      else schedule.set(channel, [programme]);
    }
    text = text.slice(position);
  }

  for (const programmes of schedule.values()) programmes.sort((a, b) => a.startsAt - b.startsAt);
  return schedule;
}

/** What is showing at `at`, and what follows it directly. */
export function programmesAt(programmes: TvProgramme[], at: number): TvGuideEntry | null {
  const index = programmes.findIndex((item) => item.startsAt <= at && at < item.endsAt);
  if (index < 0 || NOT_A_PROGRAMME.test(programmes[index].title)) return null;
  const now = programmes[index];
  const next = programmes[index + 1];
  return next && !NOT_A_PROGRAMME.test(next.title) ? { now, next } : { now };
}

/** The rest of the evening: everything real between `at` and `until`. */
export function programmesBetween(programmes: TvProgramme[], at: number, until: number): TvProgramme[] {
  return programmes
    .filter((item) => item.endsAt > at && item.startsAt < until && !NOT_A_PROGRAMME.test(item.title))
    .map(({ title, startsAt, endsAt, episode }) => ({ title, startsAt, endsAt, episode }));
}

const REFRESH_MS = 6 * 60 * 60 * 1000;
const RETRY_MS = 10 * 60 * 1000;
const DOWNLOAD_TIMEOUT_MS = 2 * 60 * 1000;

interface LoadedSource {
  schedule: Map<string, TvProgramme[]>;
  etag: string | null;
  checkAgainAt: number;
}

const loaded = new Map<SourceId, LoadedSource>();
let refreshing: Promise<void> | null = null;

async function refreshSource(source: SourceId) {
  const previous = loaded.get(source);
  try {
    const origin = process.env.TV_GUIDE_ORIGIN || "https://epgshare01.online/epgshare01";
    const response = await fetch(`${origin}/${SOURCES[source]}`, {
      headers: previous?.etag ? { "If-None-Match": previous.etag } : {},
      signal: AbortSignal.timeout(DOWNLOAD_TIMEOUT_MS),
    });
    if (response.status === 304 && previous) {
      previous.checkAgainAt = Date.now() + REFRESH_MS;
      return;
    }
    if (!response.ok || !response.body) throw new Error(`HTTP ${response.status}`);

    const compressed = Readable.fromWeb(response.body as Parameters<typeof Readable.fromWeb>[0]);
    const file = createGunzip();
    compressed.on("error", (error) => file.destroy(error));
    loaded.set(source, {
      schedule: await readSchedule(compressed.pipe(file), wantedBySource.get(source) ?? new Set()),
      etag: response.headers.get("etag"),
      checkAgainAt: Date.now() + REFRESH_MS,
    });
  } catch (error) {
    // The guide is an extra: keep yesterday's copy and never disturb the TV.
    console.warn(`TV guide "${source}" could not be refreshed:`, error instanceof Error ? error.message : error);
    loaded.set(source, {
      schedule: previous?.schedule ?? new Map(),
      etag: previous?.etag ?? null,
      checkAgainAt: Date.now() + RETRY_MS,
    });
  }
}

/** Starts a refresh in the background when one is due; one file at a time. */
export function refreshGuide() {
  const due = (Object.keys(SOURCES) as SourceId[])
    .filter((source) => (loaded.get(source)?.checkAgainAt ?? 0) <= Date.now());
  if (refreshing || !due.length) return;
  refreshing = (async () => {
    for (const source of due) await refreshSource(source);
  })().finally(() => {
    refreshing = null;
  });
}

/** False until every schedule has been tried once since the server started. */
export function isGuideReady() {
  return loaded.size === Object.keys(SOURCES).length;
}

export function findGuideChannel(channelId: string, providerName: string | undefined) {
  return GUIDE_CHANNELS[channelId]?.find(({ feed }) => !feed || feed.test(providerName ?? ""));
}

/** Everything known for a channel, or an empty list. */
export function getProgrammes(channelId: string, providerName: string | undefined): TvProgramme[] {
  const match = findGuideChannel(channelId, providerName);
  return (match && loaded.get(match.source)?.schedule.get(match.id)) ?? [];
}
