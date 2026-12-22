import type { CatalogChannel } from "./catalog";
import { getChannelDefinition, SECTIONS } from "./content";
import { findGuideChannel } from "./guide";

export const PREVIEW_STREAM = "preview";

/**
 * A stand-in channel list for looking around the site while the provider is
 * off. Only used with TV_PREVIEW=1, and only while the real list can't load.
 */
export function previewCatalog(): CatalogChannel[] {
  return SECTIONS.all.channelIds.map((id) => {
    const { aliases } = getChannelDefinition(id)!;
    return {
      streamId: PREVIEW_STREAM,
      // Prefer a name whose country has a schedule, so there is something to show.
      name: aliases.find((alias) => findGuideChannel(id, alias)) ?? aliases[0],
      categoryName: null,
      icon: null,
    };
  });
}
