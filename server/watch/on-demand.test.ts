import { createDecipheriv, createHash } from "node:crypto";
import { afterEach, describe, expect, it, vi } from "vitest";
import { MOVIE_PICKS } from "./movie-picks";
import { findPicks, OnDemand, rateVersion, readFilmList, type ProviderFilm } from "./on-demand";

const settings = {
  url: "http://provider.test",
  username: "someone",
  password: "a secret",
  relayUrl: "https://relay.test/",
};
const DUNE = 438631;

const film = (over: Partial<ProviderFilm> = {}): ProviderFilm => ({
  streamId: "1",
  name: "EN - Dune Part One (2021)",
  extension: "mp4",
  tmdbId: DUNE,
  poster: null,
  ...over,
});

const row = (id: number, name: string, tmdb: number, extension = "mp4") => ({
  num: id,
  name,
  stream_id: id,
  stream_icon: "https://image.tmdb.org/t/p/original/abc.jpg",
  tmdb: String(tmdb),
  container_extension: extension,
  category_ids: [1, 2],
});

async function* inPieces(text: string, size: number) {
  const bytes = new TextEncoder().encode(text);
  for (let at = 0; at < bytes.length; at += size) yield bytes.slice(at, at + size);
}

afterEach(() => vi.unstubAllGlobals());

describe("choosing a version of a film", () => {
  it("wants one that browsers play, not filmed in a cinema", () => {
    expect(rateVersion(film({ extension: "mkv" }))).toBe(0);
    expect(rateVersion(film({ name: "AR - Michael (HDCAM) (2026)" }))).toBe(0);
    expect(rateVersion(film({ name: "EN - Dune TS (2021)" }))).toBe(0);
  });

  it("prefers the lighter English copy", () => {
    const best = findPicks([
      film({ streamId: "4", name: "EN - Dune 4K (2021)" }),
      film({ streamId: "2", name: "AR - Dune (2021)" }),
      film({ streamId: "3" }),
      film({ streamId: "5", extension: "mkv" }),
    ]);
    expect(best.get(`tv-${DUNE}`)?.streamId).toBe("3");
  });

  it("borrows the poster of another version", () => {
    const found = findPicks([
      film({ poster: "http://elsewhere.test/a.jpg" }),
      film({ streamId: "2", extension: "mkv", poster: "https://image.tmdb.org/t/p/original/x1.jpg" }),
    ]);
    expect(found.get(`tv-${DUNE}`)?.posterUrl).toBe("https://image.tmdb.org/t/p/w342/x1.jpg");
  });
});

describe("reading the provider's list", () => {
  it("finds the wanted films wherever the pieces are cut", async () => {
    const text = JSON.stringify([
      row(7, "EN - A {strange}, name (2020)", 5),
      row(8, "EN - Amélie, [Dune] (2021)", DUNE),
      row(9, "AR - فيلم (2021)", DUNE),
    ]);
    for (const size of [1, 7, 64, 10_000]) {
      const films = await readFilmList(inPieces(text, size), new Set([DUNE]));
      expect(films.map(({ streamId, name }) => [streamId, name])).toEqual([
        ["8", "EN - Amélie, [Dune] (2021)"],
        ["9", "AR - فيلم (2021)"],
      ]);
    }
  });
});

describe("the films on the shelf", () => {
  const serve = () =>
    vi.stubGlobal(
      "fetch",
      vi.fn(async (url: URL) =>
        url.searchParams.get("action") === "get_vod_info"
          ? Response.json({ info: { duration_secs: 9300, backdrop_path: [] } })
          : Response.json([row(753, "EN - Dune Part One (2021)", DUNE)]),
      ),
    );

  it("lists only what the provider has, with their place", async () => {
    serve();
    const sections = await new OnDemand(settings).list({ [`tv-${DUNE}`]: 90 });
    expect(sections).toHaveLength(1);
    expect(sections[0].movies).toEqual([
      expect.objectContaining({ id: `tv-${DUNE}`, year: 2021, progressSeconds: 90 }),
    ]);
  });

  it("opens a film with its real length, and not one that isn't there", async () => {
    serve();
    const shelf = new OnDemand(settings);
    expect(await shelf.find(`tv-${DUNE}`)).toMatchObject({ durationMs: 9_300_000 });
    expect(await shelf.find("tv-1")).toBeNull();
  });

  it("hands out a sealed link that doesn't show the login", async () => {
    serve();
    const url = await new OnDemand(settings, () => 1_000).playUrl(`tv-${DUNE}`);
    expect(url).toMatch(/^https:\/\/relay\.test\/v\/[\w-]+$/);
    const sealed = Buffer.from(url.split("/v/")[1], "base64url");
    const key = createHash("sha256").update("for-you video links\nsomeone\na secret").digest();
    const open = createDecipheriv("aes-256-gcm", key, sealed.subarray(0, 12));
    open.setAuthTag(sealed.subarray(-16));
    const text = open.update(sealed.subarray(12, -16)).toString() + open.final().toString();
    expect(JSON.parse(text)).toEqual({ kind: "movie", id: "753", ext: "mp4", until: 43_201_000 });
  });

  it("asks for the list again after it failed", async () => {
    let now = 0;
    vi.spyOn(console, "warn").mockImplementation(() => {});
    vi.stubGlobal("fetch", vi.fn(async () => new Response("", { status: 503 })));
    const shelf = new OnDemand(settings, () => now);
    await expect(shelf.list({})).rejects.toThrow("didn't load");
    serve();
    now = 61_000;
    expect(await shelf.list({})).toHaveLength(1);
  });
});

it("names every film once", () => {
  const ids = MOVIE_PICKS.flatMap(({ movies }) => movies.map(([id]) => id));
  expect(new Set(ids).size).toBe(ids.length);
});
