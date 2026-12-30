import { describe, expect, it } from "vitest";
import type { TvChannelSummary, TvHomeRow } from "@shared/tv";
import { onNowAt } from "./guide";
import { leadWithPicture, pickFilms, startingSoon } from "./home";

const MINUTE = 60_000;
const channel = (id: string) => ({ id, label: id }) as TvChannelSummary;
const row = (id: string, ...ids: string[]): TvHomeRow => ({ id, title: id, items: ids.map(channel) });

/** Ends `left` minutes from now; the next programme follows at once. */
const showing = (title: string, left: number, { image = "https://x.test/a.jpg", next = `after ${title}` } = {}) =>
  onNowAt(
    {
      now: { title, startsAt: -30 * MINUTE, endsAt: left * MINUTE, image },
      next: { title: next, startsAt: left * MINUTE, endsAt: (left + 60) * MINUTE },
    },
    0,
  );
const lookUp = (guide: Record<string, ReturnType<typeof showing>>) => (id: string) => guide[id] ?? null;
const ids = (list: { channel: TvChannelSummary }[]) => list.map((each) => each.channel.id);

describe("the big screen", () => {
  const rows = [
    row("movies", "m1", "m2", "m3"),
    row("shows", "s1", "s2", "oxygen-us"),
    row("documentaries", "discovery-id", "d1", "d2"),
  ];

  it("starts with her own channels, then mixes the kinds, each channel once", () => {
    const all = lookUp(Object.fromEntries(["m1", "m2", "m3", "s1", "s2", "d1", "d2"].map((id) => [id, showing(id, 60)])));
    expect(ids(pickFilms([], rows, all, 0))).toEqual(["m1", "m2", "s1", "s2", "d1"]);
    expect(ids(pickFilms([channel("d2"), channel("m1"), channel("s2")], rows, all, 0))).toEqual(["d2", "m1", "m2", "s1", "s2"]);
  });

  it("leaves out true crime, shows about to end, and shows without a picture", () => {
    const guide = lookUp({
      m1: showing("ending", 9),
      m2: showing("no picture", 60, { image: "" }),
      m3: showing("fine", 60),
      "oxygen-us": showing("crime", 60),
      "discovery-id": showing("crime", 60),
    });
    expect(ids(pickFilms([channel("oxygen-us")], rows, guide, 0))).toEqual(["m3"]);
    expect(pickFilms([], rows, () => null, 0)).toEqual([]);
  });

  it("fills up from any kind when the usual mix is short", () => {
    const guide = lookUp(Object.fromEntries(["m1", "m2", "m3", "f1"].map((id) => [id, showing(id, 60)])));
    expect(ids(pickFilms([], [...rows, row("food", "f1")], guide, 0))).toEqual(["m1", "m2", "m3", "f1"]);
  });
});

it("shows a channel with a picture first", () => {
  const guide = lookUp({ a: showing("a", 60, { image: "" }), b: showing("b", 5), c: showing("c", 60) });
  expect(leadWithPicture(["a", "b", "c", "d"].map(channel), guide, 0).map(({ id }) => id)).toEqual(["c", "a", "b", "d"]);
  expect(leadWithPicture(["a"].map(channel), guide, 0).map(({ id }) => id)).toEqual(["a"]);
});

describe("starting soon", () => {
  it("lists what begins next, soonest first", () => {
    const guide = lookUp({
      a: showing("a", 50),
      b: showing("b", 20),
      same: showing("Friends", 10, { next: "Friends" }),
      far: showing("far", 200),
      repeat: showing("x", 60, { next: "after b" }),
    });
    expect(ids(startingSoon([row("shows", "a", "b", "same", "far", "repeat", "none")], guide, 0))).toEqual(["b", "a"]);
  });

  it("keeps to two for one start time and six in all", () => {
    const names = ["a", "b", "c", "d", "e", "f", "g", "h", "i"];
    const guide = lookUp(Object.fromEntries(names.map((id, i) => [id, showing(id, i < 4 ? 30 : 30 + i)])));
    expect(ids(startingSoon([row("shows", ...names)], guide, 0))).toEqual(["a", "b", "e", "f", "g", "h"]);
  });
});
