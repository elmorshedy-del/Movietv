import { describe, expect, it } from "vitest";
import { formatTimeLeft, onNowAt } from "./guide";
import { greetingAt } from "./site";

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

describe("greeting", () => {
  it("follows the clock in Tunis (UTC+1)", () => {
    expect(greetingAt(new Date("2026-01-10T03:59:00Z"))).toBe("Good evening,");
    expect(greetingAt(new Date("2026-01-10T04:00:00Z"))).toBe("Good morning,");
    expect(greetingAt(new Date("2026-01-10T11:00:00Z"))).toBe("Good afternoon,");
    expect(greetingAt(new Date("2026-01-10T17:00:00Z"))).toBe("Good evening,");
  });
});
