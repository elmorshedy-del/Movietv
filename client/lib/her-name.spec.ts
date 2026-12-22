import { describe, expect, it } from "vitest";
import { dealName } from "./her-name";

const NAMES = ["a", "b", "c", "d"];

describe("the greeting's name", () => {
  it.each([() => 0, () => 0.999, Math.random])("shows every name each round, never twice in a row", (random) => {
    const seen: string[] = [];
    let dealt: string[] = [];
    for (let visit = 0; visit < 40; visit += 1) {
      const next = dealName(NAMES, dealt, random);
      expect(next.name).not.toBe(seen[seen.length - 1]);
      seen.push(next.name);
      dealt = next.dealt;
    }
    // The first name of a new round can't be the last one shown, so it still
    // comes up later in that round: every four visits hold all four names.
    for (let i = 0; i < 40; i += 4) expect(new Set(seen.slice(i, i + 4)).size).toBe(4);
  });

  it("copes with names being added or removed later", () => {
    expect(dealName(["a", "new"], ["b", "a"]).name).toBe("new");
    expect(dealName(["only"], ["only"]).name).toBe("only");
  });
});
