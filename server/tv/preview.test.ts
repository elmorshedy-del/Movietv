import { expect, it } from "vitest";
import { rankChannelCandidates } from "./catalog";
import { getChannelDefinition, SECTIONS } from "./content";
import { findGuideChannel, GUIDE_CHANNELS } from "./guide";
import { previewCatalog } from "./preview";

it("lists every channel under its own name, with its schedule where one exists", () => {
  const rows = previewCatalog();
  SECTIONS.all.channelIds.forEach((id, index) => {
    const best = rankChannelCandidates(getChannelDefinition(id)!, rows)[0];
    expect(best?.name, id).toBe(rows[index].name);
    expect(Boolean(findGuideChannel(id, best.name)), id).toBe(id in GUIDE_CHANNELS);
  });
});
