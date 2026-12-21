import type {
  RoomTimeline,
  WatchChatMessage,
  WatchParticipant,
  WatchPlaybackState,
  WatchRoomSnapshot,
} from "./types";

export const WATCH_EVENTS = {
  // client -> server
  join: "watch:join",
  leave: "watch:leave",
  mediaReady: "watch:media-ready",
  intent: "watch:intent",
  selectMovie: "watch:select-movie",
  skipWait: "watch:skip-wait",
  chat: "watch:chat",
  mic: "watch:mic",
  clock: "watch:clock",
  stateRequest: "watch:state-request",
  // both ways: relayed untouched to the other person
  signal: "watch:signal",
  // server -> client
  joined: "watch:joined",
  snapshot: "watch:snapshot",
  participants: "watch:participants",
  playback: "watch:playback",
  chatMessage: "watch:chat-message",
  library: "watch:library",
  clockAck: "watch:clock-ack",
  error: "watch:error",
} as const;

export interface WatchJoinPayload {
  roomId: string;
  clientId: string;
  displayName: string;
}

export interface WatchLeavePayload {
  roomId: string;
  clientId: string;
}

export interface WatchMediaReadyPayload {
  roomId: string;
  roomEpoch: number;
  mediaReady: boolean;
}

interface PlaybackIntentBase {
  cmdId: string;
  roomId: string;
  /** Fences the command to the movie the sender was looking at. */
  roomEpoch: number;
}

export interface PlayIntent extends PlaybackIntentBase {
  type: "play";
  targetSeconds?: never;
}

export interface PauseIntent extends PlaybackIntentBase {
  type: "pause";
  targetSeconds?: never;
}

export interface SeekIntent extends PlaybackIntentBase {
  type: "seek";
  targetSeconds: number;
}

export type PlaybackIntent = PlayIntent | PauseIntent | SeekIntent;

export interface WatchSelectMoviePayload {
  roomId: string;
  movieId: string | null;
}

export interface WatchChatPayload {
  roomId: string;
  id: string;
  text: string;
}

export interface WatchMicPayload {
  roomId: string;
  micOn: boolean;
}

/** WebRTC handshake data. `callId` ties it to one connection attempt. */
export interface WatchSignalPayload {
  roomId: string;
  callId: string;
  ice?: unknown;
  sdp?: unknown;
}

export interface WatchClockPayload {
  t0ClientMs: number;
}

export interface WatchClockAckPayload {
  t0ClientMs: number;
  t1ServerReceiveMs: number;
  t2ServerSendMs: number;
}

export interface WatchStateRequestPayload {
  roomId: string;
}

export interface WatchJoinedPayload {
  roomId: string;
  participantId: string;
}

export interface WatchParticipantsPayload {
  roomId: string;
  participants: WatchParticipant[];
}

export type WatchTimelinePayload = RoomTimeline;
export type WatchPlaybackPayload = WatchPlaybackState;
export type WatchSnapshotPayload = WatchRoomSnapshot;
export type WatchChatMessagePayload = WatchChatMessage;

export interface WatchErrorPayload {
  code: string;
  message: string;
}
