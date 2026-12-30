import type { TvGuideEntry, TvProgramme } from "@shared/tv";

export interface OnNow {
  programme: TvProgramme;
  next?: TvProgramme;
  /** 0 to 1. */
  progress: number;
  timeLeft: string;
}

/** Turns a guide entry into what to show at `at`, rolling over to the next programme when it starts. */
export function onNowAt(entry: TvGuideEntry | undefined, at: number): OnNow | null {
  if (!entry) return null;
  const rolledOver = at >= entry.now.endsAt;
  const programme = rolledOver ? entry.next : entry.now;
  if (!programme || at < programme.startsAt || at >= programme.endsAt) return null;
  return {
    programme,
    next: rolledOver ? undefined : entry.next,
    progress: (at - programme.startsAt) / (programme.endsAt - programme.startsAt),
    timeLeft: formatTimeLeft(programme.endsAt - at),
  };
}

export function formatTimeLeft(milliseconds: number): string {
  const minutes = Math.max(1, Math.round(milliseconds / 60_000));
  if (minutes < 60) return `${minutes} min left`;
  const hours = Math.floor(minutes / 60);
  const rest = minutes % 60;
  return rest ? `${hours} h ${rest} min left` : `${hours} h left`;
}

/** "8:00 – 9:30 PM", in the way the viewer's own device writes times. */
export function formatRange({ startsAt, endsAt }: TvProgramme): string {
  // Across midnight the built-in way would write out both dates.
  if (new Date(startsAt).toDateString() !== new Date(endsAt).toDateString()) {
    return `${formatClock(startsAt)} – ${formatClock(endsAt)}`;
  }
  return new Intl.DateTimeFormat([], { hour: "numeric", minute: "2-digit" }).formatRange(startsAt, endsAt);
}

export function formatClock(time: number): string {
  return new Date(time).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" });
}

/** "8:00": for the next hours, where AM or PM goes without saying. */
export function formatShortClock(time: number): string {
  return new Intl.DateTimeFormat([], { hour: "numeric", minute: "2-digit" })
    .formatToParts(time)
    .filter(({ type }) => type !== "dayPeriod")
    .map(({ value }) => value)
    .join("")
    .trim();
}
