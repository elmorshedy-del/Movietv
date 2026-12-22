export type TvChannelQuality = "4k" | "fhd" | "hd" | "sd" | "unknown";
export type TvChannelCodec = "h264" | "h265" | "unknown";

export interface TvChannelSummary {
  id: string;
  label: string;
  description?: string;
  providerName?: string;
  categoryName?: string | null;
  icon?: string | null;
  brandIcon?: string | null;
  logoSources?: string[];
  /** Sections the channel belongs to, most characteristic first. */
  sections: string[];
  available: boolean;
  quality: TvChannelQuality;
  codec: TvChannelCodec;
}

export type TvCategoryIcon =
  | "movie"
  | "talk"
  | "fashion"
  | "food"
  | "discover"
  | "arabic";

export interface TvCategoryCard {
  id: string;
  title: string;
  to: string;
  icon: TvCategoryIcon;
  image?: string;
}

export interface TvChannelRow {
  id: string;
  title: string;
  /** Where the row's title leads, when there is more to see. */
  to?: string;
  kind: "channels";
  items: TvChannelSummary[];
}

export interface TvCategoryRow {
  id: string;
  title: string;
  kind: "categories";
  items: TvCategoryCard[];
}

export type TvHomeRow = TvChannelRow | TvCategoryRow;

export interface TvHomeResponse {
  ok: true;
  generatedAt: string;
  rows: TvHomeRow[];
  missingChannels: string[];
}

export interface TvSectionResponse {
  ok: true;
  generatedAt: string;
  id: string;
  title: string;
  channels: TvChannelSummary[];
  missingChannels: string[];
}

export interface TvChannelsResponse {
  ok: true;
  channels: TvChannelSummary[];
  missingChannels: string[];
}

export interface TvProgramme {
  title: string;
  /** Epoch milliseconds. */
  startsAt: number;
  endsAt: number;
  /** As broadcasters write it, e.g. "S2 E5". */
  episode?: string;
  description?: string;
  /** Wide artwork, full size; see client/lib/artwork.ts for smaller ones. */
  image?: string;
}

export interface TvGuideEntry {
  now: TvProgramme;
  next?: TvProgramme;
}

export interface TvGuideResponse {
  ok: true;
  /** False while the server is still fetching today's schedules. */
  ready: boolean;
  /** By channel id. Channels without a known schedule are left out. */
  channels: Record<string, TvGuideEntry>;
}

export interface TvTimelineResponse {
  ok: true;
  ready: boolean;
  /** By channel id: what is on and what follows for the next few hours, in order. */
  channels: Record<string, TvProgramme[]>;
}

export interface TvPlaybackResponse {
  ok: true;
  /** The channel is only here to look at; there is nothing to play yet. */
  preview?: boolean;
  channel: TvChannelSummary;
  streamId: string;
  playbackUrl: string | null;
  tsPlaybackUrl: string | null;
  variantIndex: number;
  variantCount: number;
}

export interface TvApiError {
  ok: false;
  error: string;
}
