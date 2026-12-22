import { HER_NAMES } from "./site";

const DECK_KEY = "movietv.names.v1";

/**
 * Deals names like a shuffled deck: all of them once before any returns, and
 * never the same one twice in a row. `dealt` lists this round's names, latest last.
 */
export function dealName(names: string[], dealt: string[], random = Math.random) {
  const last = dealt[dealt.length - 1];
  let round = dealt.filter((name) => names.includes(name));
  let left = names.filter((name) => !round.includes(name));
  if (!left.length) {
    round = [];
    left = names.length > 1 ? names.filter((name) => name !== last) : names;
  }
  const name = left[Math.floor(random() * left.length)];
  return { name, dealt: [...round, name] };
}

function readDealt(): string[] {
  try {
    const value: unknown = JSON.parse(localStorage.getItem(DECK_KEY) ?? "[]");
    return Array.isArray(value) ? value.filter((name): name is string => typeof name === "string") : [];
  } catch {
    return [];
  }
}

let current: string | null = null;

/** Picked once when the site opens, so it stays the same while she looks around. */
export function nameForThisVisit(): string {
  if (current === null) {
    const { name, dealt } = dealName(HER_NAMES, readDealt());
    current = name;
    try {
      localStorage.setItem(DECK_KEY, JSON.stringify(dealt));
    } catch {
      // Private browsing: names are still random, they just may repeat sooner.
    }
  }
  return current;
}
