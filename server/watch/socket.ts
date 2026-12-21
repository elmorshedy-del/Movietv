import type { IncomingMessage, Server as HttpServer } from "node:http";
import { Server, type Socket } from "socket.io";
import { z } from "zod";
import { MAX_CHAT_LENGTH } from "../../shared/watch/constants";
import type {
  WatchChatMessagePayload,
  WatchClockAckPayload,
  WatchErrorPayload,
  WatchJoinedPayload,
  WatchParticipantsPayload,
  WatchPlaybackPayload,
  WatchSignalPayload,
  WatchSnapshotPayload,
} from "@shared/watch/events";
import type { WatchMovie } from "@shared/watch/media";
import {
  ParticipantNotFoundError,
  RoomCapacityError,
  RoomNotFoundError,
  toPlaybackState,
  type RoomService,
} from "./room-service";
import type { StoredWatchRoom } from "./room-store";

/** How long somebody may drop off (tunnel, refresh) before the movie pauses. */
const ABSENCE_GRACE_MS = 5_000;

interface ClientToServerEvents {
  "watch:join": (payload: unknown) => void;
  "watch:leave": (payload: unknown) => void;
  "watch:state-request": (payload: unknown) => void;
  "watch:clock": (payload: unknown) => void;
  "watch:media-ready": (payload: unknown) => void;
  "watch:intent": (payload: unknown) => void;
  "watch:select-movie": (payload: unknown) => void;
  "watch:skip-wait": (payload: unknown) => void;
  "watch:chat": (payload: unknown) => void;
  "watch:mic": (payload: unknown) => void;
  "watch:signal": (payload: unknown) => void;
}

interface ServerToClientEvents {
  "watch:joined": (payload: WatchJoinedPayload) => void;
  "watch:snapshot": (payload: WatchSnapshotPayload) => void;
  "watch:participants": (payload: WatchParticipantsPayload) => void;
  "watch:playback": (payload: WatchPlaybackPayload) => void;
  "watch:chat-message": (payload: WatchChatMessagePayload) => void;
  "watch:signal": (payload: WatchSignalPayload) => void;
  "watch:library": () => void;
  "watch:clock-ack": (payload: WatchClockAckPayload) => void;
  "watch:error": (payload: WatchErrorPayload) => void;
}

interface SocketWatchBinding {
  roomId: string;
  clientId: string;
  participantId: string;
  socketId: string;
}

interface SocketData {
  watch?: SocketWatchBinding;
}

export type WatchSocketServer = Server<
  ClientToServerEvents,
  ServerToClientEvents,
  Record<string, never>,
  SocketData
>;

type WatchSocket = Socket<
  ClientToServerEvents,
  ServerToClientEvents,
  Record<string, never>,
  SocketData
>;

const joinSchema = z.object({
  roomId: z.string().trim().min(1).max(200),
  clientId: z.string().trim().min(1).max(200),
  displayName: z.string().trim().min(1).max(100),
});

const leaveSchema = z.object({
  roomId: z.string().trim().min(1).max(200),
  clientId: z.string().trim().min(1).max(200),
});

const stateRequestSchema = z.object({
  roomId: z.string().trim().min(1).max(200),
});

const clockSchema = z.object({
  t0ClientMs: z.number().finite(),
});

const roomIdField = z.string().trim().min(1).max(200);

const mediaReadySchema = z.object({
  roomId: roomIdField,
  roomEpoch: z.number().int(),
  mediaReady: z.boolean(),
});

const intentBase = {
  cmdId: z.string().trim().min(1).max(100),
  roomId: roomIdField,
  roomEpoch: z.number().int(),
};
const intentSchema = z.discriminatedUnion("type", [
  z.object({ ...intentBase, type: z.literal("play") }),
  z.object({ ...intentBase, type: z.literal("pause") }),
  z.object({
    ...intentBase,
    type: z.literal("seek"),
    targetSeconds: z.number().finite(),
  }),
]);

const selectMovieSchema = z.object({
  roomId: roomIdField,
  movieId: z.string().trim().min(1).max(200).nullable(),
});

const chatSchema = z.object({
  roomId: roomIdField,
  id: z.string().trim().min(1).max(100),
  text: z.string().trim().min(1).max(MAX_CHAT_LENGTH),
});

const micSchema = z.object({ roomId: roomIdField, micOn: z.boolean() });

const signalSchema = z.object({
  roomId: roomIdField,
  callId: z.string().trim().min(1).max(100),
  ice: z.unknown().optional(),
  sdp: z.unknown().optional(),
});

export interface WatchSocketOptions {
  /** Refuses the connection unless the visitor has entered the code. */
  authorize?: (request: IncomingMessage) => boolean;
  findMovie?: (movieId: string) => Promise<WatchMovie | null>;
  onRoomChanged?: (roomId: string) => void;
}

function bindingKey(roomId: string, clientId: string): string {
  return `${roomId}\u0000${clientId}`;
}

function errorPayload(error: unknown): WatchErrorPayload {
  if (error instanceof RoomNotFoundError) {
    return { code: "ROOM_NOT_FOUND", message: error.message };
  }
  if (error instanceof RoomCapacityError) {
    return { code: "ROOM_FULL", message: error.message };
  }
  if (error instanceof ParticipantNotFoundError) {
    return { code: "PARTICIPANT_NOT_FOUND", message: error.message };
  }
  if (error instanceof z.ZodError) {
    return { code: "INVALID_PAYLOAD", message: "Invalid Watch Together payload" };
  }
  if (error instanceof Error) {
    return { code: "INVALID_REQUEST", message: error.message };
  }
  return { code: "INTERNAL_ERROR", message: "Unexpected Watch Together error" };
}

function emitError(socket: WatchSocket, error: unknown): void {
  socket.emit("watch:error", errorPayload(error));
}

function ensureCurrentBinding(
  socket: WatchSocket,
  activeBindings: Map<string, string>,
  roomId: string,
): SocketWatchBinding {
  const binding = socket.data.watch;
  if (!binding || binding.roomId !== roomId) {
    throw new Error("Socket has not joined this Watch Together room");
  }

  const currentSocketId = activeBindings.get(
    bindingKey(binding.roomId, binding.clientId),
  );
  if (currentSocketId !== socket.id) {
    throw new Error("This Watch Together socket session has been replaced");
  }

  return binding;
}

function isSameOriginRequest(request: IncomingMessage): boolean {
  const origin = request.headers.origin;
  if (!origin) return true;
  const host = request.headers.host;
  if (!host) return false;

  try {
    return new URL(origin).host === host;
  } catch {
    return false;
  }
}

export function attachWatchSocketServer(
  httpServer: HttpServer,
  roomService: RoomService,
  nowMs: () => number = Date.now,
  options: WatchSocketOptions = {},
): WatchSocketServer {
  const activeBindings = new Map<string, string>();

  const publishPlayback = (room: StoredWatchRoom) => {
    io.to(room.roomId).emit("watch:playback", toPlaybackState(room));
    options.onRoomChanged?.(room.roomId);
  };

  const dropSocket = (socketId: string | undefined, keep: string) => {
    if (!socketId || socketId === keep) return;
    const stale = io.sockets.sockets.get(socketId);
    if (!stale) return;
    stale.emit("watch:error", {
      code: "SESSION_REPLACED",
      message: "This Watch Together session was replaced by a reconnect",
    });
    stale.disconnect(true);
  };

  const pauseIfStillAway = async (roomId: string, clientId: string) => {
    const room = await roomService.getRoom(roomId);
    const person = room.participants.find((p) => p.clientId === clientId);
    if (person?.connected || !room.wantsPlaying) return;
    publishPlayback(await roomService.pauseForAbsence(roomId));
  };

  const io: WatchSocketServer = new Server(httpServer, {
    serveClient: false,
    allowRequest: (request, callback) => {
      callback(
        null,
        isSameOriginRequest(request) && (options.authorize?.(request) ?? true),
      );
    },
  });

  io.on("connection", (socket) => {
    /** Shared shape of every room command: validate, check the seat, act. */
    const handle =
      <T extends { roomId: string }>(
        schema: z.ZodType<T>,
        action: (input: T, binding: SocketWatchBinding) => Promise<void>,
      ) =>
      (payload: unknown) => {
        void (async () => {
          try {
            const input = schema.parse(payload);
            await action(
              input,
              ensureCurrentBinding(socket, activeBindings, input.roomId),
            );
          } catch (error) {
            emitError(socket, error);
          }
        })();
      };

    socket.on(
      "watch:media-ready",
      handle(mediaReadySchema, async (input, { clientId }) => {
        const room = await roomService.setMediaReady(
          input.roomId,
          clientId,
          input.roomEpoch,
          input.mediaReady,
        );
        if (room) publishPlayback(room);
      }),
    );

    socket.on(
      "watch:intent",
      handle(intentSchema, async (input) => {
        const room = await roomService.applyIntent(input);
        if (room) publishPlayback(room);
      }),
    );

    socket.on(
      "watch:select-movie",
      handle(selectMovieSchema, async (input) => {
        const movie = input.movieId
          ? ((await options.findMovie?.(input.movieId)) ?? null)
          : null;
        if (input.movieId && !movie) throw new Error("That movie is no longer available");
        publishPlayback(await roomService.selectMovie(input.roomId, movie));
      }),
    );

    socket.on(
      "watch:skip-wait",
      handle(stateRequestSchema, async (input) => {
        publishPlayback(await roomService.skipWait(input.roomId));
      }),
    );

    socket.on(
      "watch:chat",
      handle(chatSchema, async (input, { clientId }) => {
        const message = await roomService.addMessage(
          input.roomId,
          clientId,
          input.id,
          input.text,
        );
        if (!message) return;
        io.to(input.roomId).emit("watch:chat-message", message);
        options.onRoomChanged?.(input.roomId);
      }),
    );

    socket.on(
      "watch:mic",
      handle(micSchema, async (input, { clientId }) => {
        const room = await roomService.setMic(input.roomId, clientId, input.micOn);
        io.to(input.roomId).emit("watch:participants", {
          roomId: input.roomId,
          participants: room.participants,
        });
      }),
    );

    socket.on(
      "watch:signal",
      handle(signalSchema, async (input) => {
        socket.to(input.roomId).emit("watch:signal", input);
      }),
    );

    socket.on("watch:join", (payload) => {
      void (async () => {
        try {
          const input = joinSchema.parse(payload);
          const current = socket.data.watch;
          if (
            current &&
            (current.roomId !== input.roomId || current.clientId !== input.clientId)
          ) {
            throw new Error("A socket cannot switch Watch Together identity after joining");
          }

          const result = await roomService.joinParticipant(input.roomId, {
            clientId: input.clientId,
            displayName: input.displayName,
          });

          if (!socket.connected) {
            await roomService.setParticipantConnected(input.roomId, input.clientId, false);
            return;
          }

          const key = bindingKey(input.roomId, input.clientId);
          const replacedSocketId = activeBindings.get(key);
          activeBindings.set(key, socket.id);

          socket.data.watch = {
            roomId: input.roomId,
            clientId: input.clientId,
            participantId: result.participant.participantId,
            socketId: socket.id,
          };
          await socket.join(input.roomId);

          dropSocket(replacedSocketId, socket.id);
          if (result.replacedClientId) {
            const oldKey = bindingKey(input.roomId, result.replacedClientId);
            const oldSocketId = activeBindings.get(oldKey);
            activeBindings.delete(oldKey);
            dropSocket(oldSocketId, socket.id);
          }

          socket.emit("watch:joined", {
            roomId: input.roomId,
            participantId: result.participant.participantId,
          });
          socket.emit("watch:snapshot", await roomService.getSnapshot(input.roomId));
          io.to(input.roomId).emit("watch:participants", {
            roomId: input.roomId,
            participants: result.room.participants,
          });
          publishPlayback(result.room);
        } catch (error) {
          emitError(socket, error);
        }
      })();
    });

    socket.on("watch:state-request", (payload) => {
      void (async () => {
        try {
          const input = stateRequestSchema.parse(payload);
          ensureCurrentBinding(socket, activeBindings, input.roomId);
          socket.emit("watch:snapshot", await roomService.getSnapshot(input.roomId));
        } catch (error) {
          emitError(socket, error);
        }
      })();
    });

    socket.on("watch:clock", (payload) => {
      const t1ServerReceiveMs = nowMs();
      try {
        const input = clockSchema.parse(payload);
        const t2ServerSendMs = nowMs();
        socket.emit("watch:clock-ack", {
          t0ClientMs: input.t0ClientMs,
          t1ServerReceiveMs,
          t2ServerSendMs,
        });
      } catch (error) {
        emitError(socket, error);
      }
    });

    socket.on("watch:leave", (payload) => {
      void (async () => {
        try {
          const input = leaveSchema.parse(payload);
          const binding = ensureCurrentBinding(socket, activeBindings, input.roomId);
          if (binding.clientId !== input.clientId) {
            throw new Error("Leave clientId does not match this socket session");
          }

          const room = await roomService.removeParticipant(input.roomId, input.clientId);
          activeBindings.delete(bindingKey(input.roomId, input.clientId));
          socket.data.watch = undefined;
          await socket.leave(input.roomId);

          io.to(input.roomId).emit("watch:participants", {
            roomId: input.roomId,
            participants: room.participants,
          });
          publishPlayback(await roomService.pauseForAbsence(input.roomId));
        } catch (error) {
          emitError(socket, error);
        }
      })();
    });

    socket.on("disconnect", () => {
      const binding = socket.data.watch;
      if (!binding) return;

      const key = bindingKey(binding.roomId, binding.clientId);
      if (activeBindings.get(key) !== socket.id) return;
      activeBindings.delete(key);

      void roomService
        .setParticipantConnected(binding.roomId, binding.clientId, false)
        .then((room) => {
          io.to(binding.roomId).emit("watch:participants", {
            roomId: binding.roomId,
            participants: room.participants,
          });
          setTimeout(() => {
            pauseIfStillAway(binding.roomId, binding.clientId).catch(() => {});
          }, ABSENCE_GRACE_MS).unref();
        })
        .catch(() => {
          // The transport is already gone; future joins reconcile from store truth.
        });
    });
  });

  return io;
}

export async function closeWatchSocketServer(io: WatchSocketServer): Promise<void> {
  io.disconnectSockets(true);
  io.engine.close();
  io.removeAllListeners();
}
