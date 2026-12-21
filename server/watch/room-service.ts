import { randomBytes } from "node:crypto";
import type { WatchMovie } from "@shared/watch/media";
import {
  INITIAL_ROOM_EPOCH,
  INITIAL_TIMELINE_SEQ,
  MAX_CHAT_MESSAGES,
  NORMAL_PLAYBACK_RATE,
} from "../../shared/watch/constants";
import type { PlaybackIntent } from "@shared/watch/events";
import { clampMediaTime, projectTimeline } from "../../shared/watch/timeline";
import type {
  RoomTimeline,
  TimelineReason,
  WatchChatMessage,
  WatchParticipant,
  WatchPlaybackState,
  WatchRoomSnapshot,
} from "@shared/watch/types";
import type { StoredWatchRoom, WatchRoomStore } from "./room-store";

const MAX_ROOM_PARTICIPANTS = 2;
const COMMAND_TTL_SECONDS = 120;
/** Playing again this close to the end starts the movie over. */
const RESTART_WINDOW_SECONDS = 3;
/**
 * Playback is stamped slightly in the future so both browsers have received
 * the news, and started decoding, by the time the clock begins to run.
 */
const START_LEAD_MS = 250;

export class RoomNotFoundError extends Error {
  constructor(roomId: string) {
    super(`Watch Together room not found: ${roomId}`);
    this.name = "RoomNotFoundError";
  }
}

export class RoomCapacityError extends Error {
  constructor(roomId: string) {
    super(`Watch Together room is full: ${roomId}`);
    this.name = "RoomCapacityError";
  }
}

export class ParticipantNotFoundError extends Error {
  constructor(roomId: string, clientId: string) {
    super(`Watch Together participant not found in ${roomId}: ${clientId}`);
    this.name = "ParticipantNotFoundError";
  }
}

export interface JoinParticipantInput {
  clientId: string;
  displayName: string;
}

export interface JoinParticipantResult {
  room: StoredWatchRoom;
  participant: WatchParticipant;
  reconnected: boolean;
  /** The other device this person was on, which must now be let go. */
  replacedClientId: string | null;
}

export interface RestoredRoomState {
  movie: WatchMovie | null;
  messages: WatchChatMessage[];
  progress: Record<string, number>;
}

interface RoomServiceOptions {
  nowMs?: () => number;
  roomIdFactory?: () => string;
  participantIdFactory?: () => string;
}

function secureId(prefix: string): string {
  return `${prefix}_${randomBytes(16).toString("base64url")}`;
}

function assertMovieContract(movie: WatchMovie): void {
  if (!movie.id.trim()) throw new Error("movie.id is required");
  if (!movie.videoUrl.trim()) throw new Error("movie.videoUrl is required");
  if (!movie.fingerprint.assetId.trim()) {
    throw new Error("movie.fingerprint.assetId is required");
  }
  if (!movie.fingerprint.assetVersion.trim()) {
    throw new Error("movie.fingerprint.assetVersion is required");
  }
  if (!Number.isFinite(movie.durationMs) || movie.durationMs <= 0) {
    throw new Error("movie.durationMs must be a positive finite number");
  }
  if (movie.durationMs !== movie.fingerprint.expectedDurationMs) {
    throw new Error(
      "movie.durationMs must equal fingerprint.expectedDurationMs",
    );
  }
}

function sameName(a: string, b: string): boolean {
  return a.trim().toLocaleLowerCase() === b.trim().toLocaleLowerCase();
}

function positionAt(room: StoredWatchRoom, nowMs: number): number {
  if (!room.movie || !room.timeline) return 0;
  return projectTimeline(room.timeline, nowMs, room.movie.durationMs / 1000);
}

function peopleNotReady(room: StoredWatchRoom): string[] {
  return room.participants
    .filter(
      (person) =>
        person.connected &&
        !person.mediaReady &&
        !room.notWaitingFor.includes(person.participantId),
    )
    .map((person) => person.participantId);
}

function movieTimeline(
  roomId: string,
  roomEpoch: number,
  seq: number,
  movie: WatchMovie,
  mediaTimeSeconds: number,
  nowMs: number,
  reason: TimelineReason,
): RoomTimeline {
  return {
    roomId,
    roomEpoch,
    seq,
    movieId: movie.id,
    assetId: movie.fingerprint.assetId,
    assetVersion: movie.fingerprint.assetVersion,
    isPlaying: false,
    mediaTimeSeconds,
    stampedAtServerMs: nowMs,
    playbackRate: NORMAL_PLAYBACK_RATE,
    reason,
  };
}

/** Where a movie picks up: its saved spot, or the start once it was finished. */
function resumePoint(movie: WatchMovie, progress: Record<string, number>): number {
  const saved = progress[movie.id] ?? 0;
  const duration = movie.durationMs / 1000;
  if (!Number.isFinite(saved) || saved >= duration - RESTART_WINDOW_SECONDS) return 0;
  return clampMediaTime(saved, duration);
}

/**
 * Brings the timeline in line with what the couple asked for and who is ready.
 * Every rule about "wait for each other" lives here and nowhere else.
 */
function settle(
  room: StoredWatchRoom,
  nowMs: number,
  reason: TimelineReason,
  jumpToSeconds?: number,
): StoredWatchRoom {
  if (!room.movie || !room.timeline) return room;

  const connected = new Map(
    room.participants.map((person) => [person.participantId, person]),
  );
  const notWaitingFor = room.notWaitingFor.filter((id) => {
    const person = connected.get(id);
    return person !== undefined && person.connected && !person.mediaReady;
  });
  const next = { ...room, notWaitingFor };

  const shouldPlay = next.wantsPlaying && peopleNotReady(next).length === 0;
  if (shouldPlay === room.timeline.isPlaying && jumpToSeconds === undefined) {
    return next;
  }

  const position = jumpToSeconds ?? positionAt(room, nowMs);
  return {
    ...next,
    timeline: {
      ...room.timeline,
      seq: room.timeline.seq + 1,
      isPlaying: shouldPlay,
      mediaTimeSeconds: position,
      stampedAtServerMs: shouldPlay ? nowMs + START_LEAD_MS : nowMs,
      reason:
        room.wantsPlaying && !shouldPlay && reason !== "seek"
          ? "buffer-pause"
          : reason,
    },
    progress: { ...room.progress, [room.movie.id]: position },
  };
}

export function toPlaybackState(room: StoredWatchRoom): WatchPlaybackState {
  return {
    roomId: room.roomId,
    movie: room.movie,
    timeline: room.timeline,
    wantsPlaying: room.wantsPlaying,
    waitingFor: room.wantsPlaying ? peopleNotReady(room) : [],
  };
}

function toSnapshot(room: StoredWatchRoom): WatchRoomSnapshot {
  return {
    ...toPlaybackState(room),
    mode: room.mode,
    participants: room.participants,
    messages: room.messages,
    createdAtMs: room.createdAtMs,
  };
}

export class RoomService {
  private readonly nowMs: () => number;
  private readonly roomIdFactory: () => string;
  private readonly participantIdFactory: () => string;

  constructor(
    private readonly store: WatchRoomStore,
    options: RoomServiceOptions = {},
  ) {
    this.nowMs = options.nowMs ?? Date.now;
    this.roomIdFactory = options.roomIdFactory ?? (() => secureId("room"));
    this.participantIdFactory =
      options.participantIdFactory ?? (() => secureId("participant"));
  }

  async createRoom(
    movie: WatchMovie | null,
    options: { roomId?: string; restored?: Omit<RestoredRoomState, "movie"> } = {},
  ): Promise<StoredWatchRoom> {
    if (movie) assertMovieContract(movie);

    const roomId = options.roomId ?? this.roomIdFactory();
    const now = this.nowMs();
    const progress = options.restored?.progress ?? {};
    const room: StoredWatchRoom = {
      roomId,
      mode: "couple",
      movie,
      timeline:
        movie &&
        movieTimeline(
          roomId,
          INITIAL_ROOM_EPOCH,
          INITIAL_TIMELINE_SEQ,
          movie,
          resumePoint(movie, progress),
          now,
          "room-created",
        ),
      wantsPlaying: false,
      notWaitingFor: [],
      participants: [],
      messages: (options.restored?.messages ?? []).slice(-MAX_CHAT_MESSAGES),
      progress,
      createdAtMs: now,
      updatedAtMs: now,
    };

    await this.store.createRoom(room);
    const created = await this.store.getRoom(roomId);
    if (!created) {
      throw new Error("Room store failed to return a newly-created room");
    }
    return created;
  }

  async getRoom(roomId: string): Promise<StoredWatchRoom> {
    const room = await this.store.getRoom(roomId);
    if (!room) throw new RoomNotFoundError(roomId);
    return room;
  }

  async getSnapshot(roomId: string): Promise<WatchRoomSnapshot> {
    return toSnapshot(await this.getRoom(roomId));
  }

  async joinParticipant(
    roomId: string,
    input: JoinParticipantInput,
  ): Promise<JoinParticipantResult> {
    const clientId = input.clientId.trim();
    const displayName = input.displayName.trim();

    if (!clientId) throw new Error("clientId is required");
    if (!displayName) throw new Error("displayName is required");

    const now = this.nowMs();
    let joinedParticipant: WatchParticipant | null = null;
    let reconnected = false;
    let replacedClientId: string | null = null;

    const updatedRoom = await this.store.updateRoom(roomId, (room) => {
      let existingIndex = room.participants.findIndex(
        (participant) => participant.clientId === clientId,
      );

      // The same person arriving on another device (phone instead of laptop)
      // takes their own seat back rather than being told the room is full.
      if (existingIndex < 0) {
        existingIndex = room.participants.findIndex((participant) =>
          sameName(participant.displayName, displayName),
        );
        replacedClientId = room.participants[existingIndex]?.clientId ?? null;
      }

      // Reconnect identity is resolved before capacity is checked. A full room
      // must still allow either existing clientId to refresh/rejoin its slot.
      if (existingIndex >= 0) {
        const existing = room.participants[existingIndex];
        if (!existing) {
          throw new Error("Participant index invariant failed");
        }

        const participant: WatchParticipant = {
          ...existing,
          clientId,
          displayName,
          connected: true,
          mediaReady: false,
          micOn: false,
          playbackState: "loading",
          lastSeenAtMs: now,
        };

        const participants = [...room.participants];
        participants[existingIndex] = participant;
        joinedParticipant = { ...participant };
        reconnected = true;

        return settle({ ...room, participants, updatedAtMs: now }, now, "buffer-pause");
      }

      // An empty seat is only given away when somebody new needs it.
      let seated = room.participants;
      if (seated.length >= MAX_ROOM_PARTICIPANTS) {
        const away = seated
          .filter((participant) => !participant.connected)
          .sort((a, b) => a.lastSeenAtMs - b.lastSeenAtMs)[0];
        if (!away) throw new RoomCapacityError(roomId);
        seated = seated.filter((participant) => participant !== away);
      }

      const participant: WatchParticipant = {
        participantId: this.participantIdFactory(),
        clientId,
        displayName,
        connected: true,
        mediaReady: false,
        micOn: false,
        playbackState: "joining",
        lastSeenAtMs: now,
      };

      joinedParticipant = { ...participant };

      return settle(
        { ...room, participants: [...seated, participant], updatedAtMs: now },
        now,
        "buffer-pause",
      );
    });

    if (!updatedRoom) throw new RoomNotFoundError(roomId);
    if (!joinedParticipant) {
      throw new Error("Room join completed without a participant result");
    }

    return {
      room: updatedRoom,
      participant: joinedParticipant,
      reconnected,
      replacedClientId,
    };
  }

  async setParticipantConnected(
    roomId: string,
    clientIdInput: string,
    connected: boolean,
  ): Promise<StoredWatchRoom> {
    const clientId = clientIdInput.trim();
    if (!clientId) throw new Error("clientId is required");

    const now = this.nowMs();
    let found = false;
    const updatedRoom = await this.store.updateRoom(roomId, (room) => ({
      ...room,
      participants: room.participants.map((participant) => {
        if (participant.clientId !== clientId) return participant;
        found = true;
        return {
          ...participant,
          connected,
          micOn: connected && participant.micOn,
          lastSeenAtMs: now,
          playbackState: connected
            ? participant.playbackState
            : "disconnected",
        };
      }),
      updatedAtMs: now,
    }));

    if (!updatedRoom) throw new RoomNotFoundError(roomId);
    if (!found) throw new ParticipantNotFoundError(roomId, clientId);
    return updatedRoom;
  }

  async removeParticipant(
    roomId: string,
    clientIdInput: string,
  ): Promise<StoredWatchRoom> {
    const clientId = clientIdInput.trim();
    if (!clientId) throw new Error("clientId is required");

    const now = this.nowMs();
    let found = false;
    const updatedRoom = await this.store.updateRoom(roomId, (room) => {
      const participants = room.participants.filter((participant) => {
        if (participant.clientId !== clientId) return true;
        found = true;
        return false;
      });

      return {
        ...room,
        participants,
        updatedAtMs: now,
      };
    });

    if (!updatedRoom) throw new RoomNotFoundError(roomId);
    if (!found) throw new ParticipantNotFoundError(roomId, clientId);
    return updatedRoom;
  }

  private async change(
    roomId: string,
    updater: (room: StoredWatchRoom, nowMs: number) => StoredWatchRoom,
  ): Promise<StoredWatchRoom> {
    const now = this.nowMs();
    const updated = await this.store.updateRoom(roomId, (room) => ({
      ...updater(room, now),
      updatedAtMs: now,
    }));
    if (!updated) throw new RoomNotFoundError(roomId);
    return updated;
  }

  async selectMovie(
    roomId: string,
    movie: WatchMovie | null,
  ): Promise<StoredWatchRoom> {
    if (movie) assertMovieContract(movie);
    return this.change(roomId, (room, now) => {
      const progress = { ...room.progress };
      if (room.movie) progress[room.movie.id] = positionAt(room, now);
      return {
        ...room,
        movie,
        progress,
        timeline:
          movie &&
          movieTimeline(
            roomId,
            // Epochs must keep growing even across "no movie" so late reports
            // about a previous movie can never apply to the next one.
            Math.max(room.timeline?.roomEpoch ?? 0, room.epochFloor ?? 0) + 1,
            INITIAL_TIMELINE_SEQ,
            movie,
            resumePoint(movie, progress),
            now,
            "movie-selected",
          ),
        epochFloor: Math.max(room.timeline?.roomEpoch ?? 0, room.epochFloor ?? 0),
        wantsPlaying: false,
        notWaitingFor: [],
        participants: room.participants.map((person) => ({
          ...person,
          mediaReady: false,
          playbackState: person.connected ? "loading" : "disconnected",
        })),
      };
    });
  }

  /** Swaps in fresh details (title, subtitles) without touching playback. */
  async refreshMovie(roomId: string, movie: WatchMovie): Promise<StoredWatchRoom> {
    return this.change(roomId, (room) =>
      room.movie?.id === movie.id ? { ...room, movie } : room,
    );
  }

  /** Applies play/pause/seek. Returns null when the command is out of date. */
  async applyIntent(intent: PlaybackIntent): Promise<StoredWatchRoom | null> {
    if (await this.store.hasProcessedCommand(intent.roomId, intent.cmdId)) return null;

    let applied = false;
    const room = await this.change(intent.roomId, (current, now) => {
      if (!current.movie || current.timeline?.roomEpoch !== intent.roomEpoch) {
        return current;
      }
      applied = true;
      const duration = current.movie.durationMs / 1000;

      if (intent.type === "seek") {
        return settle(current, now, "seek", clampMediaTime(intent.targetSeconds, duration));
      }
      if (intent.type === "pause") {
        return settle({ ...current, wantsPlaying: false }, now, "pause");
      }
      const atEnd = positionAt(current, now) >= duration - RESTART_WINDOW_SECONDS;
      return settle(
        { ...current, wantsPlaying: true },
        now,
        "play",
        atEnd && !current.timeline.isPlaying ? 0 : undefined,
      );
    });
    if (!applied) return null;
    await this.store.markProcessedCommand(intent.roomId, intent.cmdId, COMMAND_TTL_SECONDS);
    return room;
  }

  async setMediaReady(
    roomId: string,
    clientId: string,
    roomEpoch: number,
    mediaReady: boolean,
  ): Promise<StoredWatchRoom | null> {
    let applied = false;
    const room = await this.change(roomId, (current, now) => {
      if (current.timeline?.roomEpoch !== roomEpoch) return current;
      const participants = current.participants.map((person) => {
        if (person.clientId !== clientId || person.mediaReady === mediaReady) {
          return person;
        }
        applied = true;
        return {
          ...person,
          mediaReady,
          playbackState: mediaReady ? ("ready" as const) : ("buffering" as const),
        };
      });
      return applied ? settle({ ...current, participants }, now, "resume") : current;
    });
    return applied ? room : null;
  }

  /** Carries on without whoever is still loading. */
  async skipWait(roomId: string): Promise<StoredWatchRoom> {
    return this.change(roomId, (room, now) =>
      settle(
        { ...room, notWaitingFor: [...room.notWaitingFor, ...peopleNotReady(room)] },
        now,
        "resume",
      ),
    );
  }

  /** Stops the movie because somebody left, keeping the place for later. */
  async pauseForAbsence(roomId: string): Promise<StoredWatchRoom> {
    return this.change(roomId, (room, now) =>
      settle({ ...room, wantsPlaying: false }, now, "partner-left"),
    );
  }

  async setMic(
    roomId: string,
    clientId: string,
    micOn: boolean,
  ): Promise<StoredWatchRoom> {
    return this.change(roomId, (room) => ({
      ...room,
      participants: room.participants.map((person) =>
        person.clientId === clientId ? { ...person, micOn } : person,
      ),
    }));
  }

  /** Adds a chat line. Returns null if this message id was already stored. */
  async addMessage(
    roomId: string,
    clientId: string,
    id: string,
    text: string,
  ): Promise<WatchChatMessage | null> {
    let added: WatchChatMessage | null = null;
    await this.change(roomId, (room, now) => {
      const author = room.participants.find((person) => person.clientId === clientId);
      if (!author) throw new ParticipantNotFoundError(roomId, clientId);
      if (room.messages.some((message) => message.id === id)) return room;
      added = { id, authorName: author.displayName, text, sentAtMs: now };
      return {
        ...room,
        messages: [...room.messages, added].slice(-MAX_CHAT_MESSAGES),
      };
    });
    return added;
  }

  /** What is worth keeping across a server restart. */
  async getDurableState(roomId: string): Promise<{
    movieId: string | null;
    messages: WatchChatMessage[];
    progress: Record<string, number>;
  }> {
    const room = await this.getRoom(roomId);
    const progress = { ...room.progress };
    if (room.movie) progress[room.movie.id] = positionAt(room, this.nowMs());
    return { movieId: room.movie?.id ?? null, messages: room.messages, progress };
  }

  async forgetProgress(roomId: string, movieId: string): Promise<void> {
    await this.change(roomId, (room) => {
      const progress = { ...room.progress };
      delete progress[movieId];
      return { ...room, progress };
    });
  }
}
