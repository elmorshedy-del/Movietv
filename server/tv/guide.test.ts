import { describe, expect, it } from "vitest";
import { CHANNELS } from "./content";
import { findGuideChannel, GUIDE_CHANNELS, parseXmltvTime, programmesAt, programmesBetween, readSchedule } from "./guide";

const HOUR = 60 * 60 * 1000;
const NOON = Date.UTC(2026, 0, 10, 12);

const XML = `<?xml version="1.0"?><tv>
  <channel id="One.tv"><display-name>One</display-name></channel>
  <programme start="20260110080000 +0000" stop="20260110090000 +0000" channel="One.tv"><title>Over</title></programme>
  <programme channel="One.tv" start="20260110123000 +0000" stop="20260110140000 +0000"><title lang="en">Next &amp; last</title><icon src="http://dtil.tmsimg.com/assets/p1.jpg?w=960&amp;h=540" /><episode-num system="onscreen">S1 E5</episode-num></programme>
  <programme start="20260110130000 +0200" stop="20260110143000 +0200" channel="One.tv">
    <title lang="ar">\u0645\u0633\u0644\u0633\u0644 It&#39;s on</title><desc>Not a &lt;title&gt;</desc><icon src="https://sat.tvhttps://broken.svg" /></programme>
  <programme start="20260110110000 +0000" stop="20260110140000 +0000" channel="Other.tv"><title>Not ours</title></programme>
</tv>`;

async function* inPieces(text: string, size: number) {
  const bytes = new TextEncoder().encode(text);
  for (let i = 0; i < bytes.length; i += size) yield bytes.subarray(i, i + size);
}

describe("TV guide", () => {
  it("reads XMLTV times in any time zone", () => {
    expect(parseXmltvTime("20260110120000 +0000")).toBe(NOON);
    expect(parseXmltvTime("20260110143000 +0230")).toBe(NOON);
    expect(parseXmltvTime("20260110070000 -0500")).toBe(NOON);
    expect(parseXmltvTime("soon")).toBeNaN();
  });

  // Downloads arrive cut anywhere, including inside a tag or a letter.
  it.each([1, 7, 100_000])("reads only our channels from %i-byte pieces", async (size) => {
    const schedule = await readSchedule(inPieces(XML, size), new Set(["One.tv"]), NOON);
    expect([...schedule.keys()]).toEqual(["One.tv"]);
    expect(schedule.get("One.tv")).toEqual([
      { title: "\u0645\u0633\u0644\u0633\u0644 It's on", startsAt: NOON - HOUR, endsAt: NOON + HOUR / 2, description: "Not a <title>" },
      {
        title: "Next & last",
        startsAt: NOON + HOUR / 2,
        endsAt: NOON + 2 * HOUR,
        episode: "S1 E5",
        image: "https://dtil.tmsimg.com/assets/p1.jpg",
      },
    ]);
  });

  it("answers what is on and what follows, or nothing at all", () => {
    const programme = (title: string, from: number, to: number) => ({
      title,
      startsAt: NOON + from * HOUR,
      endsAt: NOON + to * HOUR,
    });
    const film = programme("A film", 0, 2);
    const news = programme("News", 2, 3);
    const filler = programme("TV guide is not available", 3, 5);

    expect(programmesAt([film, news, filler], NOON)).toEqual({ now: film, next: news });
    expect(programmesAt([film, news, filler], news.startsAt)).toEqual({ now: news });
    expect(programmesAt([film, news, filler], filler.startsAt)).toBeNull();
    expect(programmesAt([film], NOON + 9 * HOUR)).toBeNull();
    const titles = programmesBetween([film, news, filler], news.startsAt, NOON + 9 * HOUR).map(({ title }) => title);
    expect(titles).toEqual(["News"]);
  });

  it("only uses a country's schedule for that country's broadcast", () => {
    expect(findGuideChannel("tlc", "TLC [US] FHD")?.source).toBe("us");
    expect(findGuideChannel("tlc", "|UK| TLC HD")?.source).toBe("uk");
    expect(findGuideChannel("tlc", "[VIP]OSN_TLC_FHD")).toBeUndefined();
    expect(findGuideChannel("nessma", "NESSMA")).toBeUndefined();
  });

  it("names channels that exist", () => {
    const known = new Set(Object.values(CHANNELS).map((channel) => channel.id));
    expect(Object.keys(GUIDE_CHANNELS).filter((id) => !known.has(id))).toEqual([]);
  });
});
