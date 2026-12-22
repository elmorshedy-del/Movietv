/** How each channel looks when its own name is the picture. */
export interface ChannelBrand {
  /** Tile light and shade. */
  colors: [light: string, dark: string];
  /**
   * "white": the logo is a clean outline, shown in white like the rest.
   * "badge": the logo is a solid shape that only reads in its own colours.
   */
  logo?: "white" | "badge";
  /** The name set in type, for channels with no usable logo file. */
  type?: { main: string; sub?: string; style?: keyof typeof TYPE_STYLES };
}

/** Sizes are in em, so a name scales with whatever box it sits in. */
export const TYPE_STYLES = {
  bold: "text-[1.5em] font-extrabold tracking-[-0.05em]",
  wide: "text-[1.05em] font-bold tracking-[0.16em]",
  italic: "text-[1.6em] font-extrabold italic tracking-[-0.06em] px-[0.12em]",
  serif: "font-display text-[1.35em] font-semibold tracking-[-0.01em]",
  arabic: "font-arabic text-[1.55em] font-bold leading-[1.35]",
} as const;

const FALLBACK: ChannelBrand = { colors: ["#7a3344", "#2a1118"] };

const BRANDS: Record<string, ChannelBrand> = {
  hbo: { colors: ["#4b4f63", "#12131b"], logo: "white" },
  "hbo-signature": { colors: ["#5a4a78", "#171225"], type: { main: "HBO", sub: "Signature" } },
  showtime: { colors: ["#b3141f", "#30060a"], logo: "white" },
  "showtime-women": { colors: ["#b02a63", "#300a1c"], logo: "white" },
  "starz-cinema": { colors: ["#1b6d7c", "#071f26"], logo: "white" },
  "starz-comedy": { colors: ["#b9601d", "#331704"], logo: "white" },
  "osn-movies-premiere": { colors: ["#8a5a16", "#241503"], type: { main: "OSN", sub: "Movies Premiere" } },
  "osn-yahala-aflam": { colors: ["#1f7a63", "#06231b"], type: { main: "ياهلا أفلام", sub: "OSN Yahala", style: "arabic" } },
  "bein-movies-premiere": { colors: ["#64358f", "#1c0b2c"], type: { main: "beIN", sub: "Movies Premiere" } },
  "sky-cinema-premiere": { colors: ["#4a1d5e", "#150719"], logo: "badge" },
  "netflix-arabic-1": { colors: ["#a80f18", "#260307"], type: { main: "NETFLIX", sub: "Arabic" } },
  "netflix-cinema": { colors: ["#7c0d14", "#1c0205"], type: { main: "NETFLIX", sub: "Cinema" } },

  "rotana-cinema-eg": { colors: ["#1b7d74", "#052522"], type: { main: "روتانا سينما", sub: "Rotana Cinema", style: "arabic" } },
  "rotana-classic": { colors: ["#94682a", "#291a06"], type: { main: "روتانا كلاسيك", sub: "Rotana Classic", style: "arabic" } },
  "art-aflam-1": { colors: ["#2f5aa6", "#0a1834"], type: { main: "ART", sub: "Aflam 1", style: "wide" } },
  "art-aflam-2": { colors: ["#7a3f9a", "#210d2d"], type: { main: "ART", sub: "Aflam 2", style: "wide" } },
  "art-cinema": { colors: ["#9a3c3c", "#2a0c0c"], type: { main: "ART", sub: "Cinema", style: "wide" } },
  "nile-cinema": { colors: ["#256a9c", "#071e30"], type: { main: "نايل سينما", sub: "Nile Cinema", style: "arabic" } },
  "mbc-2": { colors: ["#2a62a8", "#081a33"], logo: "badge" },
  "mbc-max": { colors: ["#c0531a", "#361303"], logo: "white" },

  "abc-us": { colors: ["#3d4a78", "#0e1224"], logo: "badge" },
  "nbc-us": { colors: ["#5b46a0", "#170f30"], logo: "white" },
  "e-entertainment": { colors: ["#b8344a", "#340a13"], logo: "white" },
  "amc-us": { colors: ["#3f6a5c", "#0e1f1a"], logo: "white" },
  "fx-us": { colors: ["#54545e", "#141417"], logo: "white" },
  "fxx-us": { colors: ["#3d5f9e", "#0d182c"], logo: "white" },
  "usa-network": { colors: ["#1f55a8", "#071833"], logo: "white" },
  "freeform-us": { colors: ["#a32a8c", "#2e0726"], logo: "white" },
  "oxygen-us": { colors: ["#4d4d2b", "#15150a"], logo: "badge" },

  "osn-woman": { colors: ["#b04a78", "#321020"], type: { main: "OSN", sub: "Woman" } },
  tlc: { colors: ["#7a2a52", "#220a16"], logo: "badge" },
  "fashion-tv": { colors: ["#8d7350", "#241b10"], type: { main: "fashiontv", style: "serif" } },
  hgtv: { colors: ["#1d8093", "#06252c"], logo: "white" },
  "food-network": { colors: ["#8a3a24", "#260d06"], logo: "badge" },
  fatafeat: { colors: ["#c04b32", "#38110a"], type: { main: "فتافيت", sub: "Fatafeat", style: "arabic" } },
  "cbc-sofra": { colors: ["#a8741a", "#2e1d03"], type: { main: "سفرة", sub: "CBC Sofra", style: "arabic" } },

  "bbc-earth": { colors: ["#2b7a55", "#082317"], type: { main: "BBC", sub: "Earth", style: "wide" } },
  discovery: { colors: ["#2263b5", "#081b36"], logo: "white" },
  "discovery-science": { colors: ["#2c5a78", "#0a1b26"], logo: "badge" },
  "discovery-id": { colors: ["#b3322a", "#330b08"], logo: "white" },
  "nat-geo-wild": { colors: ["#4b7a26", "#132207"], logo: "white" },
  "nat-geo": { colors: ["#a87f14", "#2d2002"], logo: "white" },
  "animal-planet": { colors: ["#1d6fc0", "#061d38"], logo: "white" },
  history: { colors: ["#94652a", "#281807"], logo: "white" },
  "travel-channel": { colors: ["#6d3fa0", "#1c0d2d"], logo: "white" },

  "mbc-masr": { colors: ["#8f2030", "#29070c"], logo: "badge" },
  "mbc-masr-2": { colors: ["#6b2436", "#1e080e"], logo: "badge" },
  "mbc-4": { colors: ["#b0327a", "#320b21"], type: { main: "mbc4", style: "italic" } },
  dmc: { colors: ["#4a3aa8", "#130e30"], type: { main: "dmc" } },
  "dmc-drama": { colors: ["#8a2f86", "#270b26"], type: { main: "dmc", sub: "Drama" } },
  "on-e": { colors: ["#b8860f", "#322302"], type: { main: "ON" } },
  "on-drama": { colors: ["#9c4a1c", "#2b1204"], type: { main: "ON", sub: "Drama" } },
  "el-hiwar": { colors: ["#1f6fa8", "#061f31"], type: { main: "الحوار التونسي", sub: "El Hiwar", style: "arabic" } },
  attessia: { colors: ["#a02a3c", "#2d0a10"], logo: "badge" },
  nessma: { colors: ["#2a8a8a", "#082828"], type: { main: "نسمة", sub: "Nessma", style: "arabic" } },
  hannibal: { colors: ["#a3552a", "#2e1406"], type: { main: "حنبعل", sub: "Hannibal", style: "arabic" } },
  "tunisia-national-1": { colors: ["#a3202c", "#2f070b"], logo: "white" },
};

export const channelBrand = (id: string): ChannelBrand => BRANDS[id] ?? FALLBACK;

/** The channel's colours as a softly lit backdrop. */
export function brandBackground(id: string): string {
  const [light, dark] = channelBrand(id).colors;
  return `radial-gradient(120% 130% at 82% -10%, ${light} 0%, ${dark} 78%)`;
}
