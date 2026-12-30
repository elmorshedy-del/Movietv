import type { TvChannelSummary, TvHomeRow, TvProgramme } from "@shared/tv";
import type { OnNow } from "./guide";

const MINUTE = 60_000;

/** True crime is fine to browse to, but not to be greeted by. */
const NOT_ON_THE_BIG_SCREEN = new Set(["discovery-id", "oxygen-us"]);
const FILMS = 5;
/** Anything closer to its end isn't worth sitting down for. */
const WORTH_STARTING_MS = 10 * MINUTE;

export interface Film {
  channel: TvChannelSummary;
  onNow: OnNow;
}

type LookUp = (channelId: string) => OnNow | null;

/**
 * What the big screen goes through: up to two of her own channels, then a mix
 * of kinds. Just before the hour little qualifies, so any kind may fill in.
 */
export function pickFilms(hers: TvChannelSummary[], rows: TvHomeRow[], onNow: LookUp, at: number): Film[] {
  const fit = (channels: TvChannelSummary[]): Film[] =>
    channels.flatMap((channel) => {
      const current = onNow(channel.id);
      const fits =
        current?.programme.image &&
        current.programme.endsAt - at > WORTH_STARTING_MS &&
        !NOT_ON_THE_BIG_SCREEN.has(channel.id);
      return fits ? [{ channel, onNow: current }] : [];
    });
  const of = (kind: string) => fit(rows.find((row) => row.id === kind)?.items ?? []);
  const inOrder = [
    ...fit(hers).slice(0, 2),
    ...of("movies").slice(0, 2),
    ...of("shows").slice(0, 2),
    ...of("documentaries").slice(0, 1),
    ...rows.flatMap((row) => of(row.id)),
  ];
  const seen = new Set<string>();
  return inOrder.filter(({ channel }) => !seen.has(channel.id) && seen.add(channel.id)).slice(0, FILMS);
}

/** Puts a channel with a picture first, where it is shown large. */
export function leadWithPicture(channels: TvChannelSummary[], onNow: LookUp, at: number): TvChannelSummary[] {
  const lead = channels.find((channel) => {
    const current = onNow(channel.id);
    return current?.programme.image && current.programme.endsAt - at > WORTH_STARTING_MS;
  });
  return lead ? [lead, ...channels.filter((channel) => channel !== lead)] : channels;
}

export interface Upcoming {
  channel: TvChannelSummary;
  programme: TvProgramme;
}

/** The next things to begin, soonest first. */
export function startingSoon(rows: TvHomeRow[], onNow: LookUp, at: number): Upcoming[] {
  const titles = new Set<string>();
  const atTheSameTime = new Map<number, number>();
  return rows
    .flatMap((row) => row.items)
    .flatMap((channel): Upcoming[] => {
      const current = onNow(channel.id);
      const next = current?.next;
      // Another episode of the same show is not news.
      return next && next.startsAt - at < 180 * MINUTE && next.title !== current.programme.title
        ? [{ channel, programme: next }]
        : [];
    })
    .sort((a, b) => a.programme.startsAt - b.programme.startsAt)
    .filter(({ programme }) => {
      if (titles.has(programme.title)) return false;
      // Two for each start time at most, or one busy hour fills the list.
      const already = atTheSameTime.get(programme.startsAt) ?? 0;
      if (already === 2) return false;
      atTheSameTime.set(programme.startsAt, already + 1);
      titles.add(programme.title);
      return true;
    })
    .slice(0, 6);
}
