import type { WatchMovie } from "./media";

export type WatchParticipantState =
  | "joining"
  | "loading"
  | "ready"
  | "playing"
  | "paused"
  | "buffering"
  | "disconnected";

/**
 * Logical room participant identity.
 *
 * participantId is room-scoped identity; clientId survives browser refreshes.
 * Socket identity is deliberately transport-level and does not belong here.
 */
export interface WatchParticipant {
  participantId: string;
  clientId: string;
  connected: boolean;
  /** True once this person's player can play the current movie smoothly. */
  mediaReady: boolean;
  micOn: boolean;
  playbackState: WatchParticipantState;
  lastSeenAtMs: number;
}

export type TimelineReason =
  | "room-created"
  | "movie-selected"
  | "play"
  | "pause"
  | "seek"
  | "buffer-pause"
  | "resume"
  | "partner-left";

/**
 * Canonical server-authored playback state.
 *
 * The asset identity is duplicated here intentionally so every timeline update
 * is fenced to the exact movie revision without trusting a mutable title/URL.
 */
export interface RoomTimeline {
  roomId: string;
  roomEpoch: number;
  seq: number;
  movieId: string;
  assetId: string;
  assetVersion: string;
  isPlaying: boolean;
  mediaTimeSeconds: number;
  stampedAtServerMs: number;
  playbackRate: number;
  reason: TimelineReason;
}

export interface WatchChatMessage {
  id: string;
  /** The clientId of the screen it was written on. */
  authorId: string;
  text: string;
  sentAtMs: number;
}

/**
 * Everything about playback that both people must agree on.
 *
 * `wantsPlaying` is what the couple asked for; `timeline.isPlaying` is what is
 * really happening. They differ while the movie waits for somebody to load.
 */
export interface WatchPlaybackState {
  roomId: string;
  movie: WatchMovie | null;
  timeline: RoomTimeline | null;
  wantsPlaying: boolean;
  /** participantIds the movie is currently waiting for. */
  waitingFor: string[];
}

export interface WatchRoomSnapshot extends WatchPlaybackState {
  mode: "couple";
  participants: WatchParticipant[];
  messages: WatchChatMessage[];
  createdAtMs: number;
}

export interface MediaGenerationIdentity {
  movieId: string;
  assetId: string;
  assetVersion: string;
  roomEpoch: number;
}
