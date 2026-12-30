import { describe, expect, it } from "vitest";
import { formatRange, formatShortClock, formatTimeLeft, onNowAt } from "./guide";
import { greetingAt, skyAt } from "./site";

const MINUTE = 60_000;

describe("what's on now", () => {
  const entry = {
    now: { title: "A film", startsAt: 0, endsAt: 100 * MINUTE },
    next: { title: "News", startsAt: 100 * MINUTE, endsAt: 130 * MINUTE },
  };

  it("shows progress, then moves to the next programme by itself", () => {
    expect(onNowAt(entry, 25 * MINUTE)).toMatchObject({
      programme: entry.now,
      next: entry.next,
      progress: 0.25,
      timeLeft: "1 h 15 min left",
    });
    expect(onNowAt(entry, 100 * MINUTE)).toMatchObject({ programme: entry.next, next: undefined, progress: 0 });
    expect(onNowAt(entry, 130 * MINUTE)).toBeNull();
    expect(onNowAt(undefined, 0)).toBeNull();
  });

  it("words the time left", () => {
    expect(formatTimeLeft(10_000)).toBe("1 min left");
    expect(formatTimeLeft(59 * MINUTE)).toBe("59 min left");
    expect(formatTimeLeft(120 * MINUTE)).toBe("2 h left");
  });
});

it("never writes dates, even across midnight", () => {
  const at = (day: number, hour: number) => new Date(2026, 11, day, hour, 30).getTime();
  const late = formatRange({ title: "", startsAt: at(30, 22), endsAt: at(31, 0) });
  expect(late).toMatch(/30.*30/);
  expect(late).not.toMatch(/2026|\//);
  expect(formatRange({ title: "", startsAt: at(30, 20), endsAt: at(30, 21) })).not.toMatch(/2026/);
  expect(formatShortClock(at(30, 20))).toMatch(/^(8|20):30$/);
});

describe("the sky over Tunis", () => {
  const sky = (time: string) => skyAt(new Date(time));

  it("follows the winter sun, up at 7:30 and down at 17:10", () => {
    expect(sky("2026-12-30T05:00:00Z")).toBe("night");
    expect(sky("2026-12-30T06:30:00Z")).toBe("sunrise");
    expect(sky("2026-12-30T11:00:00Z")).toBe("day");
    expect(sky("2026-12-30T16:10:00Z")).toBe("sunset");
    expect(sky("2026-12-30T17:30:00Z")).toBe("night");
    expect(sky("2026-12-31T23:30:00Z")).toBe("night");
  });

  it("follows the summer sun, up at 5:00 and down at 19:40", () => {
    expect(sky("2026-06-21T02:30:00Z")).toBe("night");
    expect(sky("2026-06-21T04:00:00Z")).toBe("sunrise");
    expect(sky("2026-06-21T17:00:00Z")).toBe("day");
    expect(sky("2026-06-21T18:40:00Z")).toBe("sunset");
    expect(sky("2026-06-21T20:30:00Z")).toBe("night");
  });
});

describe("greeting", () => {
  it("follows the clock in Tunis (UTC+1)", () => {
    expect(greetingAt(new Date("2026-01-10T03:59:00Z"))).toBe("Good evening,");
    expect(greetingAt(new Date("2026-01-10T04:00:00Z"))).toBe("Good morning,");
    expect(greetingAt(new Date("2026-01-10T11:00:00Z"))).toBe("Good afternoon,");
    expect(greetingAt(new Date("2026-01-10T17:00:00Z"))).toBe("Good evening,");
  });
});
