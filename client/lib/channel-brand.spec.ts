import { expect, it } from "vitest";
import { CHANNELS } from "../../server/tv/content";
import { channelBrand } from "./channel-brand";

it("gives every channel we show either a logo file or a name set in type", () => {
  const unused = ["cbs-us", "bravo-us", "lifetime-us", "tnt-us", "hallmark-us"];
  for (const { id, brandIcon } of Object.values(CHANNELS)) {
    if (unused.includes(id)) continue;
    const brand = channelBrand(id);
    expect(brand.logo ? brandIcon : brand.type?.main, id).toBeTruthy();
  }
});
