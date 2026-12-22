import { expect, it } from "vitest";
import { artworkUrl } from "./artwork";

it("asks each picture server for a small copy in its own way", () => {
  expect(artworkUrl("https://dtil.tmsimg.com/assets/p1.jpg", 640)).toBe("https://dtil.tmsimg.com/assets/p1.jpg?w=640&h=360");
  expect(artworkUrl("https://images.metadata.sky.com/pd-image/a/16-9", 480)).toBe(
    "https://images.metadata.sky.com/pd-image/a/16-9/480",
  );
  expect(artworkUrl("https://shahid.mbc.net/mediaObject/a", 480)).toBe(
    "https://shahid.mbc.net/mediaObject/a?width=480&height=270",
  );
});
