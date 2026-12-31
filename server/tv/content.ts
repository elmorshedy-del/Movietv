import { TV_SECTIONS, type TvSectionId } from "../../shared/tv";
import { getChannelLogoSources } from "./logos";

/**
 * Editorial/product configuration lives here on purpose.
 *
 * Adding, removing, reordering, or swapping channels should normally require
 * edits only in this file. Provider stream ids are deliberately never stored
 * here because they are mutable; catalog.ts resolves the best live variant at
 * runtime from stable logical channel definitions.
 */
export interface ChannelDefinition {
  id: string;
  label: string;
  description?: string;
  aliases: string[];
  exclude?: string[];
  categoryHints?: string[];
  brandIcon?: string;
  logoSources?: string[];
}

export interface SectionDefinition {
  id: string;
  title: string;
  channelIds: string[];
}

function channel(
  id: string,
  label: string,
  aliases: string[],
  options: Omit<ChannelDefinition, "id" | "label" | "aliases"> = {},
): ChannelDefinition {
  const curatedLogoSources = getChannelLogoSources(id);
  return {
    id,
    label,
    aliases,
    ...options,
    brandIcon: options.brandIcon || curatedLogoSources[0],
    logoSources: options.logoSources || curatedLogoSources,
  };
}

export const CHANNELS: Record<string, ChannelDefinition> = {
  hbo: channel("hbo", "HBO", ["HBO [US]", "HBO US"], {
    exclude: ["signature", "family", "latino", "zone"],
  }),
  hboSignature: channel("hbo-signature", "HBO Signature", ["HBO Signature [US]", "HBO Signature"]),
  showtime: channel("showtime", "Showtime", ["Showtime HD [US]", "Showtime [US]"], {
    exclude: ["women", "extreme", "family", "next"],
  }),
  showtimeWomen: channel("showtime-women", "Showtime Women", ["Showtime Women [US]", "Showtime Women"]),
  starzCinema: channel("starz-cinema", "STARZ Cinema", ["Starz Cinema FHD [US]", "Starz Cinema [US]", "Starz Cinema"]),
  starzComedy: channel("starz-comedy", "STARZ Comedy", ["Starz Comedy FHD [US]", "Starz Comedy [US]", "Starz Comedy"]),
  osnPremiere: channel("osn-movies-premiere", "OSN Movies Premiere", ["OSN Movies Premiere FHD", "OSN Movies Premiere"]),
  osnYahala: channel("osn-yahala-aflam", "OSN YaHala Aflam", ["OSN YaHala Aflam FHD", "OSN YaHala Aflam"]),
  beinMovies: channel("bein-movies-premiere", "beIN Movies Premiere", ["beIN_Movies_Premiere", "beIN Movies Premiere", "beIN Premiere 1"]),
  skyCinema: channel("sky-cinema-premiere", "Sky Cinema Premiere", ["Sky Cinema Premiere [UK]", "Sky Cinema Premiere"]),
  netflixArabic: channel("netflix-arabic-1", "Netflix Arabic", ["NETFLIX ARABIC 1", "Netflix Arabic 1", "Netflix Aflam"]),
  netflixCinema: channel("netflix-cinema", "Netflix Cinema", ["NETFLIX Cinema", "Netflix Cinema"]),

  rotanaCinema: channel("rotana-cinema-eg", "Rotana Cinema", ["Rotana Cinema EG 4K", "Rotana Cinema EG HD", "Rotana Cinema EG", "Rotana Cinema Egypt", "Rotana Cinema Masr"]),
  rotanaClassic: channel("rotana-classic", "Rotana Classic", ["Rotana Classic 4K", "Rotana Classic HD", "Rotana Classic"]),
  artAflam1: channel("art-aflam-1", "ART Aflam 1", ["ART Aflam 1"]),
  artAflam2: channel("art-aflam-2", "ART Aflam 2", ["ART Aflam 2"]),
  artCinema: channel("art-cinema", "ART Cinema", ["ART Cinema"]),
  nileCinema: channel("nile-cinema", "Nile Cinema", ["Nile Cinema [EG]", "Nile Cinema"]),
  mbc2: channel("mbc-2", "MBC 2", ["MBC 2 FHD", "MBC 2HD", "MBC 2"]),
  mbcMax: channel("mbc-max", "MBC Max", ["MBC Max FHD", "MBC Max HD", "MBC Max"]),

  abc: channel("abc-us", "ABC", ["ABC [US]", "ABC HD [US]", "US| ABC 7 NEW YORK NY (WABC)"]),
  nbc: channel("nbc-us", "NBC", ["NBC [US]", "NBC HD [US]", "US| NBC 4 NEW YORK NY (WNBC)"]),
  cbs: channel("cbs-us", "CBS", ["CBS [US]", "CBS HD [US]", "US| CBS 2 NEW YORK NY (WCBS)"]),
  eEntertainment: channel("e-entertainment", "E!", ["E! [US]", "E! Entertainment [US]", "[Vip]OSN_E!_FHD", "OSN_E!_SD"]),
  bravo: channel("bravo-us", "Bravo", ["Bravo HD [US]", "Bravo [US]"]),
  lifetime: channel("lifetime-us", "Lifetime", ["Lifetime [US]", "Lifetime HD [US]"]),
  amc: channel("amc-us", "AMC", ["AMC HD [US]", "AMC [US]"]),
  fx: channel("fx-us", "FX", ["FX TV [US]", "FX HD [US]", "FX [US]"]),
  fxx: channel("fxx-us", "FXX", ["FXX HD [US]", "FXX [US]"]),
  tnt: channel("tnt-us", "TNT", ["TNT HD [US]", "TNT [US]"]),
  usaNetwork: channel("usa-network", "USA Network", ["USA Network HD [US]", "USA Network [US]"]),
  freeform: channel("freeform-us", "Freeform", ["Freeform [US]", "Freeform HD [US]"]),
  hallmark: channel("hallmark-us", "Hallmark Channel", ["Hallmark [US]", "Hallmark Channel [US]"]),
  oxygen: channel("oxygen-us", "Oxygen", ["Oxygen [US]", "Oxygen HD [US]"]),

  osnWoman: channel("osn-woman", "OSN Woman", ["[Vip]OSN Woman HD", "OSN Woman HD", "OSN Woman"]),
  tlc: channel("tlc", "TLC", ["[Vip]OSN_TLC_FHD", "[Vip]OSN_TLC_HD", "TLC [US]", "TLC [UK]"]),
  fashionTv: channel("fashion-tv", "Fashion TV", ["Fashion TV HD", "Fashion TV"]),
  hgtv: channel("hgtv", "HGTV", ["HGTV HD", "HGTV [US]", "HGTV |UK|"]),
  foodNetwork: channel("food-network", "Food Network", ["Food Network [US]", "Food Network [UK]", "Food Network"]),
  fatafeat: channel("fatafeat", "Fatafeat", ["beIN FataFeat", "FataFeat"]),
  cbcSofra: channel("cbc-sofra", "CBC Sofra", ["CBC Sofra [EG]", "CBC Sofra"]),

  bbcEarth: channel("bbc-earth", "BBC Earth", ["beIN_BBC Earth HD", "BBC Earth HD", "BBC Earth"]),
  discovery: channel(
    "discovery",
    "Discovery",
    ["[Vip]OSN_Discovery_FHD", "[Vip]OSN_Discovery_Channel_HD", "DiscoveryHD", "Discovery [US]"],
    { exclude: ["discovery science", "discovery id", "discovery family"] },
  ),
  discoveryScience: channel("discovery-science", "Discovery Science", ["[Vip]Osn_Discovery_Science_HD", "Discovery Science [US]"]),
  discoveryId: channel("discovery-id", "Investigation Discovery", ["[Vip]OSN_Discovery ID_FHD", "ID [US]", "Discovery ID [US]", "Investigation Discovery [US]"]),
  natGeoWild: channel("nat-geo-wild", "Nat Geo Wild", ["[Vip]OSN_Nat Geo Wild_FHD", "Nat Geo Wild [US]"]),
  natGeo: channel(
    "nat-geo",
    "National Geographic",
    ["Nat Geo [US]", "National Geo AD [AR]", "Nat. Geo. AD"],
    { exclude: ["nat geo wild", "national geo wild", "national geographic wild"] },
  ),
  animalPlanet: channel("animal-planet", "Animal Planet", ["Animal Planet [US]", "Animal Planet |UK|"]),
  history: channel("history", "History", ["[Vip]OSN_History_FHD", "[Vip]Osn_History_HD", "History [US]"]),
  travel: channel("travel-channel", "Travel Channel", ["Travel Channel [UK]", "Travel Channel [US]", "Travel Channel"]),

  mbcMasr: channel("mbc-masr", "MBC Masr", ["MBC Masr FHD", "MBC Masr HD", "MBC Masr"], {
    exclude: ["mbc masr 2"],
  }),
  mbcMasr2: channel("mbc-masr-2", "MBC Masr 2", ["MBC Masr 2 FHD", "MBC Masr 2 HD", "MBC Masr 2"]),
  mbc4: channel("mbc-4", "MBC 4", ["MBC 4 FHD", "MBC 4HD", "MBC 4 HEVC", "MBC 4"]),
  dmc: channel("dmc", "DMC", ["DMC [EG]", "DMC", "DMC TV"], { exclude: ["dmc drama"] }),
  dmcDrama: channel("dmc-drama", "DMC Drama", ["DMC DRAMA [EG]", "DMC DRAMA", "DMC DRAMA TV"]),
  onE: channel("on-e", "ON", ["ON E [EG]", "ON E"], { exclude: ["on drama"] }),
  onDrama: channel("on-drama", "ON Drama", ["ON DRAMA[EG]", "ON DRAMA [EG]", "ON DRAMA"]),
  elHiwar: channel("el-hiwar", "El Hiwar El Tounsi", ["El Hiwar El Tounsi [TN]", "El Hiwar El Tounsi", "ELHIWAR ETTOUNSI", "Al Hiwar Tunisia"]),
  attessia: channel("attessia", "Attessia", ["Attessia TV [TN]", "Attessia TV", "Attessia"]),
  nessma: channel("nessma", "Nessma", ["Nessma [TN]", "Nessma", "Nessma Ejdida"]),
  hannibal: channel("hannibal", "Hannibal", ["HANNIBAL [TN]", "Hannibal [TN]", "HANNIBAL"]),
  tunis1: channel("tunisia-national-1", "El Watania 1", ["Tunisia National 1 [TN]", "Tunisia National 1", "El Watania 1", "Watania 1", "Tunisia 1"]),
};

/**
 * Every channel has one home, so nothing shows up twice. The best-known come
 * first: this is also the order on the home page. Names are in shared/tv.ts.
 */
const SECTION_CHANNELS: Record<TvSectionId, string[]> = {
  // Films in English, including the Arab channels that show Hollywood.
  movies: ["hbo", "showtime", "starz-cinema", "mbc-2", "sky-cinema-premiere", "mbc-max", "osn-movies-premiere", "bein-movies-premiere", "netflix-cinema", "hbo-signature", "showtime-women", "starz-comedy"],
  shows: ["abc-us", "nbc-us", "fx-us", "amc-us", "freeform-us", "usa-network", "fxx-us"],
  // Films and shows in Arabic.
  arabic: ["rotana-cinema-eg", "mbc-masr", "mbc-4", "dmc", "el-hiwar", "attessia", "nessma", "on-e", "mbc-masr-2", "dmc-drama", "on-drama", "hannibal", "tunisia-national-1", "netflix-arabic-1", "rotana-classic", "nile-cinema", "art-aflam-1", "art-aflam-2", "art-cinema", "osn-yahala-aflam"],
  reality: ["tlc", "e-entertainment", "osn-woman", "fashion-tv"],
  food: ["food-network", "hgtv", "cbc-sofra", "fatafeat"],
  // Oxygen is true crime, like Investigation Discovery.
  documentaries: ["nat-geo", "discovery", "bbc-earth", "history", "animal-planet", "nat-geo-wild", "travel-channel", "discovery-science", "discovery-id", "oxygen-us"],
};

export const SECTIONS: Record<string, SectionDefinition> = Object.fromEntries(
  [
    ...TV_SECTIONS.map(({ id, title }) => ({ id, title, channelIds: SECTION_CHANNELS[id] })),
    {
      id: "all",
      title: "All channels",
      channelIds: TV_SECTIONS.flatMap(({ id }) => SECTION_CHANNELS[id]),
    },
  ].map((section) => [section.id, section]),
);

export function getChannelSection(channelId: string): TvSectionId | undefined {
  return TV_SECTIONS.find(({ id }) => SECTION_CHANNELS[id].includes(channelId))?.id;
}

export function getChannelDefinition(id: string): ChannelDefinition | undefined {
  return Object.values(CHANNELS).find((entry) => entry.id === id);
}
