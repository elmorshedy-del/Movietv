import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { io, type Socket } from "socket.io-client";
import { OUR_ROOM_ID } from "@shared/watch/constants";
import {
  WATCH_EVENTS,
  type WatchClockAckPayload,
  type WatchErrorPayload,
  type WatchJoinedPayload,
  type WatchParticipantsPayload,
  type WatchSignalPayload,
} from "@shared/watch/events";
import type {
  WatchChatMessage,
  WatchParticipant,
  WatchPlaybackState,
  WatchRoomSnapshot,
} from "@shared/watch/types";
import { watchApi } from "./api";
import { ClockEstimator } from "./clock";

const CLOCK_BURST = 5;
const CLOCK_BURST_GAP_MS = 200;
const CLOCK_INTERVAL_MS = 10_000;

export type RoomStatus =
  | "connecting"
  | "joined"
  | "reconnecting"
  /** The same person opened the room somewhere else. */
  | "moved"
  | "full"
  | "signed-out";

export interface WatchRoom {
  status: RoomStatus;
  me: WatchParticipant | null;
  partner: WatchParticipant | null;
  playback: WatchPlaybackState | null;
  messages: WatchChatMessage[];
  /** Goes up each time the shelf changes, so lists know to refresh. */
  libraryVersion: number;
  /** Goes up on every (re)join, so others can start their part afresh. */
  joinCount: number;
  serverNowMs: () => number;
  play: () => void;
  pause: () => void;
  seek: (seconds: number) => void;
  selectMovie: (movieId: string | null) => void;
  skipWait: () => void;
  reportReady: (roomEpoch: number, mediaReady: boolean) => void;
  sendChat: (text: string) => void;
  setMicOn: (micOn: boolean) => void;
  sendSignal: (signal: Omit<WatchSignalPayload, "roomId">) => void;
  onSignal: (listener: (signal: WatchSignalPayload) => void) => () => void;
}

function clientId(): string {
  const key = "watch-together:device";
  try {
    const saved = localStorage.getItem(key);
    if (saved) return saved;
    const created = crypto.randomUUID();
    localStorage.setItem(key, created);
    return created;
  } catch {
    return crypto.randomUUID();
  }
}

export function useWatchRoom(
  displayName: string,
  onError: (message: string) => void,
): WatchRoom {
  const [status, setStatus] = useState<RoomStatus>("connecting");
  const [myId, setMyId] = useState<string | null>(null);
  const [participants, setParticipants] = useState<WatchParticipant[]>([]);
  const [playback, setPlayback] = useState<WatchPlaybackState | null>(null);
  const [messages, setMessages] = useState<WatchChatMessage[]>([]);
  const [libraryVersion, setLibraryVersion] = useState(0);
  const [joinCount, setJoinCount] = useState(0);
  const socketRef = useRef<Socket | null>(null);
  const epochRef = useRef<number | null>(null);
  const clockRef = useRef(new ClockEstimator());
  const signalListeners = useRef(new Set<(signal: WatchSignalPayload) => void>());
  const onErrorRef = useRef(onError);
  onErrorRef.current = onError;

  useEffect(() => {
    const device = clientId();
    const socket = io({ transports: ["websocket", "polling"] });
    socketRef.current = socket;
    let stopped = false;
    let retry: number | undefined;
    const clockTimers = new Set<number>();

    const askTime = () => {
      if (socket.connected) socket.emit(WATCH_EVENTS.clock, { t0ClientMs: Date.now() });
    };
    const join = () =>
      socket.emit(WATCH_EVENTS.join, { roomId: OUR_ROOM_ID, clientId: device, displayName });

    const applyPlayback = (next: WatchPlaybackState) => {
      epochRef.current = next.timeline?.roomEpoch ?? null;
      setPlayback(next);
    };

    socket.on("connect", () => {
      for (let i = 0; i < CLOCK_BURST; i += 1) {
        clockTimers.add(window.setTimeout(askTime, i * CLOCK_BURST_GAP_MS));
      }
      join();
    });
    const clockInterval = window.setInterval(askTime, CLOCK_INTERVAL_MS);

    socket.on(WATCH_EVENTS.clockAck, (ack: WatchClockAckPayload) => {
      clockRef.current.addExchange({ ...ack, t3ClientReceiveMs: Date.now() });
    });
    socket.on(WATCH_EVENTS.joined, ({ participantId }: WatchJoinedPayload) => {
      setMyId(participantId);
    });
    socket.on(WATCH_EVENTS.snapshot, (snapshot: WatchRoomSnapshot) => {
      setParticipants(snapshot.participants);
      setMessages(snapshot.messages);
      applyPlayback(snapshot);
      setStatus("joined");
      setJoinCount((count) => count + 1);
    });
    socket.on(WATCH_EVENTS.participants, (payload: WatchParticipantsPayload) => {
      setParticipants(payload.participants);
    });
    socket.on(WATCH_EVENTS.playback, applyPlayback);
    socket.on(WATCH_EVENTS.chatMessage, (message: WatchChatMessage) => {
      setMessages((current) =>
        current.some((known) => known.id === message.id) ? current : [...current, message],
      );
    });
    socket.on(WATCH_EVENTS.library, () => setLibraryVersion((version) => version + 1));
    socket.on(WATCH_EVENTS.signal, (signal: WatchSignalPayload) => {
      for (const listener of signalListeners.current) listener(signal);
    });

    socket.on(WATCH_EVENTS.error, (error: WatchErrorPayload) => {
      if (error.code === "SESSION_REPLACED") {
        setStatus("moved");
        socket.disconnect();
      } else if (error.code === "ROOM_FULL") {
        setStatus("full");
        socket.disconnect();
      } else if (error.code === "ROOM_NOT_FOUND") {
        // The server has only just started and is still opening the room.
        retry = window.setTimeout(join, 1_000);
      } else {
        onErrorRef.current(error.message);
      }
    });

    socket.on("disconnect", (reason) => {
      if (stopped || reason === "io client disconnect") return;
      setStatus((current) => (current === "joined" ? "reconnecting" : current));
      // A server restart ends the session on purpose; come back by ourselves.
      if (reason === "io server disconnect") {
        retry = window.setTimeout(() => {
          setStatus((current) => {
            if (current !== "moved" && current !== "full") socket.connect();
            return current;
          });
        }, 1_000);
      }
    });
    socket.on("connect_error", () => {
      void watchApi
        .session()
        .then((session) => {
          if (stopped || session.signedIn) return;
          socket.disconnect();
          setStatus("signed-out");
        })
        .catch(() => {});
    });

    return () => {
      stopped = true;
      window.clearTimeout(retry);
      window.clearInterval(clockInterval);
      for (const timer of clockTimers) window.clearTimeout(timer);
      socket.disconnect();
      socketRef.current = null;
    };
  }, [displayName]);

  const send = useCallback((event: string, payload: object) => {
    socketRef.current?.emit(event, { roomId: OUR_ROOM_ID, ...payload });
  }, []);

  const actions = useMemo(() => {
    const intent = (body: { type: string; targetSeconds?: number }) => {
      if (epochRef.current === null) return;
      send(WATCH_EVENTS.intent, {
        cmdId: crypto.randomUUID(),
        roomEpoch: epochRef.current,
        ...body,
      });
    };
    return {
      serverNowMs: () => clockRef.current.serverNowMs(Date.now()),
      play: () => intent({ type: "play" }),
      pause: () => intent({ type: "pause" }),
      seek: (targetSeconds: number) => intent({ type: "seek", targetSeconds }),
      selectMovie: (movieId: string | null) => send(WATCH_EVENTS.selectMovie, { movieId }),
      skipWait: () => send(WATCH_EVENTS.skipWait, {}),
      reportReady: (roomEpoch: number, mediaReady: boolean) =>
        send(WATCH_EVENTS.mediaReady, { roomEpoch, mediaReady }),
      sendChat: (text: string) => send(WATCH_EVENTS.chat, { id: crypto.randomUUID(), text }),
      setMicOn: (micOn: boolean) => send(WATCH_EVENTS.mic, { micOn }),
      sendSignal: (signal: Omit<WatchSignalPayload, "roomId">) =>
        send(WATCH_EVENTS.signal, signal),
      onSignal: (listener: (signal: WatchSignalPayload) => void) => {
        signalListeners.current.add(listener);
        return () => {
          signalListeners.current.delete(listener);
        };
      },
    };
  }, [send]);

  const me = participants.find((person) => person.participantId === myId) ?? null;
  const partner = participants.find((person) => person.participantId !== myId) ?? null;
  return {
    status,
    me,
    partner,
    playback,
    messages,
    libraryVersion,
    joinCount,
    ...actions,
  };
}
