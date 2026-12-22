import { describe, expect, it } from "vitest";
import { TV_SECTIONS } from "../../shared/tv";
import { CHANNELS, SECTIONS, getChannelSection } from "./content";

describe("TV content configuration", () => {
  const definitions = Object.values(CHANNELS);
  const knownIds = new Set(definitions.map((channel) => channel.id));

  it("uses unique stable logical channel ids with usable aliases", () => {
    const ids = definitions.map((channel) => channel.id);
    expect(new Set(ids).size).toBe(ids.length);

    for (const channel of definitions) {
      expect(channel.id).toMatch(/^[a-z0-9]+(?:-[a-z0-9]+)*$/);
      expect(channel.label.trim().length).toBeGreaterThan(0);
      expect(channel.aliases.length).toBeGreaterThan(0);
      expect(channel.aliases.every((alias) => alias.trim().length > 0)).toBe(true);
    }
  });

  it("gives every channel on the site exactly one section", () => {
    const placed = TV_SECTIONS.flatMap(({ id }) => SECTIONS[id].channelIds);
    const twice = placed.filter((id, index) => placed.indexOf(id) !== index);
    expect(twice).toEqual([]);
    expect(placed.filter((id) => !knownIds.has(id))).toEqual([]);
    expect(SECTIONS.all.channelIds).toEqual(placed);
  });

  it("tells each channel which section it is in", () => {
    for (const { id } of TV_SECTIONS) {
      expect(SECTIONS[id].channelIds.length, id).toBeGreaterThan(0);
      for (const channelId of SECTIONS[id].channelIds) expect(getChannelSection(channelId), channelId).toBe(id);
    }
    expect(getChannelSection("no-such-channel")).toBeUndefined();
  });

  it("defines a deterministic logo fallback list for every channel", () => {
    for (const channel of definitions) {
      expect(Array.isArray(channel.logoSources), channel.id).toBe(true);
      expect(channel.logoSources?.every((source) => source.startsWith("https://")), channel.id).toBe(true);
      if (channel.logoSources?.length) {
        expect(channel.brandIcon, channel.id).toBe(channel.logoSources[0]);
      }
    }
  });
});
