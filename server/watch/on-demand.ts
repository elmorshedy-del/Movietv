import { createCipheriv, createHash, randomBytes } from "node:crypto";
import type { WatchCatalogSection, WatchMovie } from "@shared/watch/media";
import { LibraryError } from "./library";
import { MOVIE_PICKS, type MoviePick } from "./movie-picks";

const KEEP_LIST_MS = 12 * 60 * 60 * 1000;
const RETRY_LIST_MS = 60 * 1000;
const LINK_MS = 12 * 60 * 60 * 1000;
const LIST_TIMEOUT_MS = 45 * 1000;
const DETAILS_TIMEOUT_MS = 15 * 1000;
const ID_PREFIX = "tv-";

export interface OnDemandSettings {
  url: string;
  username: string;
  password: string;
  /** Where video-relay runs. It carries the video, so this server doesn't. */
  relayUrl: string;
}

/** One file at the provider. */
export interface ProviderFilm {
  streamId: string;
  name: string;
  extension: string;
  tmdbId: number;
  poster: string | null;
}

interface FoundFilm {
  pick: MoviePick;
  streamId: string;
  extension: string;
  posterUrl: string | null;
}

/**
 * Films come in several versions. Browsers play MP4 and not MKV, a copy filmed
 * in a cinema is no fun, and 4K is too heavy for most connections.
 */
export function rateVersion(film: ProviderFilm): number {
  if (film.extension !== "mp4") return 0;
  if (/\b(hd)?(cam|ts)(rip)?\b/i.test(film.name)) return 0;
  let score = 100;
  if (/4k|2160|uhd/i.test(film.name)) score -= 60;
  if (/hevc|h\.?265|x265/i.test(film.name)) score -= 50;
  if (/^\s*en\b/i.test(film.name)) score += 30;
  else if (/^\s*(ar|4k)\b/i.test(film.name)) score += 10;
  if (/dub|multi|مدبلج/i.test(film.name)) score -= 15;
  return score;
}

function tmdbPicture(value: string | null, size: "w342" | "w1280"): string | null {
  const file = value?.match(
    /^https?:\/\/image\.tmdb\.org\/t\/p\/\w+\/([\w-]+\.(?:jpe?g|png|webp))$/i,
  )?.[1];
  return file ? `https://image.tmdb.org/t/p/${size}/${file}` : null;
}

export function findPicks(films: ProviderFilm[]): Map<string, FoundFilm> {
  const versions = new Map<number, ProviderFilm[]>();
  for (const film of films) {
    versions.set(film.tmdbId, [...(versions.get(film.tmdbId) ?? []), film]);
  }
  const found = new Map<string, FoundFilm>();
  for (const pick of MOVIE_PICKS.flatMap(({ movies }) => movies)) {
    const all = versions.get(pick[0]) ?? [];
    const best = all.reduce<ProviderFilm | null>(
      (top, film) => (rateVersion(film) > (top ? rateVersion(top) : 0) ? film : top),
      null,
    );
    if (!best) continue;
    found.set(`${ID_PREFIX}${pick[0]}`, {
      pick,
      streamId: best.streamId,
      extension: best.extension,
      posterUrl:
        [best, ...all].map((film) => tmdbPicture(film.poster, "w342")).find((poster) => poster) ??
        null,
    });
  }
  return found;
}

/**
 * Picks the wanted films out of the provider's list as it arrives. The list has
 * tens of thousands of films, too much to hold at once on a small server.
 */
export async function readFilmList(
  chunks: AsyncIterable<Uint8Array>,
  wanted: ReadonlySet<number>,
): Promise<ProviderFilm[]> {
  const decoder = new TextDecoder();
  const films: ProviderFilm[] = [];
  let rest = "";
  const take = (text: string) => {
    const from = text.indexOf("{");
    if (from < 0) return;
    let row: Record<string, unknown>;
    try {
      row = JSON.parse(`${text.slice(from)}}`) as Record<string, unknown>;
    } catch {
      return; // One unreadable film is no reason to lose the rest.
    }
    const tmdbId = Number(row.tmdb);
    const streamId = String(row.stream_id ?? "");
    if (!wanted.has(tmdbId) || !/^\d+$/.test(streamId)) return;
    films.push({
      streamId,
      name: String(row.name ?? ""),
      extension: String(row.container_extension ?? "").toLowerCase(),
      tmdbId,
      poster: row.stream_icon ? String(row.stream_icon) : null,
    });
  };
  for await (const chunk of chunks) {
    const rows = (rest + decoder.decode(chunk, { stream: true })).split(/\}(?=\s*[,\]])/);
    rest = rows.pop() ?? "";
    rows.forEach(take);
  }
  return films;
}

/** The provider's films, ready to pick and watch together. */
export class OnDemand {
  private films: Promise<Map<string, FoundFilm>> | null = null;
  private readonly movies = new Map<string, WatchMovie>();
  private loadAgainAtMs = 0;
  private readonly linkKey: Buffer;

  constructor(
    private readonly settings: OnDemandSettings,
    private readonly nowMs: () => number = Date.now,
  ) {
    // The relay makes the same key from the same login.
    this.linkKey = createHash("sha256")
      .update(`for-you video links\n${settings.username}\n${settings.password}`)
      .digest();
  }

  static owns(id: string): boolean {
    return id.startsWith(ID_PREFIX);
  }

  private ask(params: Record<string, string>, timeoutMs: number): Promise<Response> {
    const url = new URL(`${this.settings.url.replace(/\/+$/, "")}/player_api.php`);
    const { username, password } = this.settings;
    url.search = new URLSearchParams({ username, password, ...params }).toString();
    return fetch(url, { signal: AbortSignal.timeout(timeoutMs) });
  }

  private async readFilms(): Promise<Map<string, FoundFilm>> {
    const response = await this.ask({ action: "get_vod_streams" }, LIST_TIMEOUT_MS);
    if (!response.ok || !response.body) throw new Error(`film list: HTTP ${response.status}`);
    const wanted = new Set(MOVIE_PICKS.flatMap(({ movies }) => movies.map(([tmdbId]) => tmdbId)));
    const found = findPicks(
      await readFilmList(response.body as unknown as AsyncIterable<Uint8Array>, wanted),
    );
    if (!found.size) throw new Error("film list: none of the films were there");
    return found;
  }

  private load(): Promise<Map<string, FoundFilm>> {
    if (this.films && this.nowMs() < this.loadAgainAtMs) return this.films;
    const previous = this.films;
    this.loadAgainAtMs = this.nowMs() + KEEP_LIST_MS;
    const reading = this.readFilms().catch((error: unknown) => {
      // The address holds the login, so only the message is written down.
      console.warn("Films: could not read the list", (error as Error | null)?.message);
      this.loadAgainAtMs = this.nowMs() + RETRY_LIST_MS;
      if (previous) return previous;
      this.films = null;
      throw new LibraryError(502, "The movies didn't load. Try again in a moment.");
    });
    // While a newer list arrives, the one from this morning will do.
    if (previous) {
      void reading.then(() => (this.films = reading)).catch(() => {});
      return previous;
    }
    this.films = reading;
    return reading;
  }

  warmUp(): void {
    this.load().catch(() => {});
  }

  async list(progress: Record<string, number>): Promise<WatchCatalogSection[]> {
    const found = await this.load();
    return MOVIE_PICKS.map(({ title, movies }) => ({
      title,
      movies: movies.flatMap(([tmdbId, name, year]) => {
        const id = `${ID_PREFIX}${tmdbId}`;
        const film = found.get(id);
        if (!film) return [];
        return [
          { id, title: name, year, posterUrl: film.posterUrl, progressSeconds: progress[id] ?? 0 },
        ];
      }),
    })).filter(({ movies }) => movies.length > 0);
  }

  async find(id: string): Promise<WatchMovie | null> {
    const known = this.movies.get(id);
    if (known) return known;
    const film = (await this.load()).get(id);
    if (!film) return null;
    const { durationMs, picture } = await this.readDetails(film.streamId);
    const movie: WatchMovie = {
      id,
      title: film.pick[1],
      // Shown wide, where a tall poster would lose its head and feet.
      posterUrl: picture ?? film.posterUrl,
      videoUrl: `/api/watch/movies/${id}/play`,
      durationMs,
      subtitles: [],
      fingerprint: { assetId: id, assetVersion: film.streamId, expectedDurationMs: durationMs },
    };
    this.movies.set(id, movie);
    return movie;
  }

  private async readDetails(
    streamId: string,
  ): Promise<{ durationMs: number; picture: string | null }> {
    try {
      const response = await this.ask(
        { action: "get_vod_info", vod_id: streamId },
        DETAILS_TIMEOUT_MS,
      );
      const details = (await response.json()) as {
        info?: { duration_secs?: unknown; backdrop_path?: unknown };
      };
      const seconds = Number(details.info?.duration_secs);
      const backdrops = details.info?.backdrop_path;
      const backdrop = Array.isArray(backdrops) ? String(backdrops[0] ?? "") : null;
      if (seconds > 0) {
        return { durationMs: Math.round(seconds * 1000), picture: tmdbPicture(backdrop, "w1280") };
      }
    } catch (error) {
      console.warn("Films: could not read a film's details", (error as Error | null)?.message);
    }
    throw new LibraryError(502, "That movie didn't open. Try again in a moment.");
  }

  /** A link that works for this film only, for half a day, and hides the login. */
  async playUrl(id: string): Promise<string> {
    const film = (await this.load()).get(id);
    if (!film) throw new LibraryError(404, "That movie is no longer here.");
    const iv = randomBytes(12);
    const cipher = createCipheriv("aes-256-gcm", this.linkKey, iv);
    const item = {
      kind: "movie",
      id: film.streamId,
      ext: film.extension,
      until: this.nowMs() + LINK_MS,
    };
    const sealed = Buffer.concat([
      iv,
      cipher.update(JSON.stringify(item), "utf8"),
      cipher.final(),
      cipher.getAuthTag(),
    ]);
    return `${this.settings.relayUrl.replace(/\/+$/, "")}/v/${sealed.toString("base64url")}`;
  }
}
