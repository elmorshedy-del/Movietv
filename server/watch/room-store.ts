import type { WatchMovie } from "@shared/watch/media";
import type {
  RoomTimeline,
  WatchChatMessage,
  WatchParticipant,
} from "@shared/watch/types";

export interface StoredWatchRoom {
  roomId: string;
  mode: "couple";
  movie: WatchMovie | null;
  timeline: RoomTimeline | null;
  /** Highest epoch used so far, remembered while no movie is chosen. */
  epochFloor?: number;
  wantsPlaying: boolean;
  /** People the couple chose not to wait for, until they are ready again. */
  notWaitingFor: string[];
  participants: WatchParticipant[];
  messages: WatchChatMessage[];
  /** Where each movie was left, in seconds, keyed by movie id. */
  progress: Record<string, number>;
  createdAtMs: number;
  updatedAtMs: number;
}

export type StoredRoomUpdater = (room: StoredWatchRoom) => StoredWatchRoom;

/**
 * Persistence seam for active Watch Together rooms.
 *
 * V1 uses a single-process in-memory implementation. Later Redis/other durable
 * adapters must preserve these semantics rather than leaking persistence into
 * the room domain service.
 */
export interface WatchRoomStore {
  createRoom(room: StoredWatchRoom): Promise<void>;
  getRoom(roomId: string): Promise<StoredWatchRoom | null>;
  updateRoom(
    roomId: string,
    updater: StoredRoomUpdater,
  ): Promise<StoredWatchRoom | null>;
  deleteRoom(roomId: string): Promise<void>;
  hasProcessedCommand(roomId: string, cmdId: string): Promise<boolean>;
  markProcessedCommand(
    roomId: string,
    cmdId: string,
    ttlSeconds: number,
  ): Promise<void>;
}

export function cloneStoredWatchRoom(room: StoredWatchRoom): StoredWatchRoom {
  return {
    ...room,
    movie: room.movie && {
      ...room.movie,
      subtitles: room.movie.subtitles.map((track) => ({ ...track })),
      fingerprint: { ...room.movie.fingerprint },
    },
    timeline: room.timeline && { ...room.timeline },
    notWaitingFor: [...room.notWaitingFor],
    participants: room.participants.map((participant) => ({ ...participant })),
    messages: room.messages.map((message) => ({ ...message })),
    progress: { ...room.progress },
  };
}
