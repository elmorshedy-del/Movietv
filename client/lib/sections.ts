/** The channel types she can pick from, in menu order. Ids match server/tv/content.ts. */
export const SECTIONS = [
  { id: "movies", label: "Movies" },
  { id: "us-tv", label: "Shows" },
  { id: "lifestyle", label: "Lifestyle" },
  { id: "discover", label: "Documentaries" },
  { id: "arabic", label: "Arabic" },
] as const;
