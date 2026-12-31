import type { Server as HttpServer } from "node:http";
import express, { type Router } from "express";
import { OUR_ROOM_ID } from "../../shared/watch/constants";
import type { WatchChatMessage } from "@shared/watch/types";
import type { SiteAuth } from "../site-auth";
import { createWatchRouter } from "./api";
import { readWatchConfig, type WatchConfig } from "./config";
import { InMemoryWatchRoomStore } from "./in-memory-room-store";
import { MovieLibrary } from "./library";
import { OnDemand } from "./on-demand";
import { RoomService, toPlaybackState } from "./room-service";
import {
  attachWatchSocketServer,
  closeWatchSocketServer,
  type WatchSocketServer,
} from "./socket";
import { LocalMediaStorage, S3MediaStorage, type MediaStorage } from "./storage";

const ROOM_STATE_KEY = "room/state.json";
const SAVE_DELAY_MS = 3_000;
/** While playing nothing else changes, so the place is saved on a timer. */
const PLACE_SAVE_INTERVAL_MS = 30_000;

interface SavedRoom {
  movieId: string | null;
  messages: WatchChatMessage[];
  progress: Record<string, number>;
}

export interface WatchTogether {
  router: Router;
  /** Opens the live connection on the same port as the website. */
  attach(httpServer: HttpServer): void;
  close(): Promise<void>;
}

function openStorage(config: WatchConfig): MediaStorage | null {
  if (config.s3) return new S3MediaStorage(config.s3);
  if (config.mediaDir) return new LocalMediaStorage(config.mediaDir);
  return null;
}

/** Puts the whole feature together from the server's settings. */
export function createWatchTogether(
  auth: SiteAuth,
  config: WatchConfig = readWatchConfig(),
): WatchTogether {
  const storage = openStorage(config);
  const library = storage && new MovieLibrary(storage);
  const onDemand = config.onDemand && new OnDemand(config.onDemand);
  onDemand?.warmUp();
  const findMovie = async (movieId: string) =>
    (await (OnDemand.owns(movieId) ? onDemand : library)?.find(movieId)) ?? null;
  const rooms = new RoomService(new InMemoryWatchRoomStore());
  let io: WatchSocketServer | null = null;
  let saveTimer: NodeJS.Timeout | null = null;
  /** Off when the saved room exists but could not be read, to not wipe it. */
  let mayOverwriteSavedRoom = true;

  const restore = async (): Promise<void> => {
    let saved: SavedRoom | null = null;
    try {
      const body = await storage?.get(ROOM_STATE_KEY);
      saved = body ? (JSON.parse(body.toString("utf8")) as SavedRoom) : null;
    } catch (error) {
      mayOverwriteSavedRoom = false;
      console.warn("Watch Together: could not restore the room", error);
    }
    const movie = saved?.movieId
      ? await findMovie(saved.movieId).catch(() => null)
      : null;
    await rooms.createRoom(movie ?? null, {
      roomId: OUR_ROOM_ID,
      restored: { messages: saved?.messages ?? [], progress: saved?.progress ?? {} },
    });
  };
  const ready = restore();

  const saveNow = async (): Promise<void> => {
    if (saveTimer) clearTimeout(saveTimer);
    saveTimer = null;
    await ready;
    if (!storage || !mayOverwriteSavedRoom) return;
    const state: SavedRoom = await rooms.getDurableState(OUR_ROOM_ID);
    await storage.put(ROOM_STATE_KEY, JSON.stringify(state), "application/json");
  };

  const saveInBackground = () => {
    saveNow().catch((error: unknown) => {
      console.warn("Watch Together: could not save the room", error);
    });
  };

  const saveSoon = () => {
    saveTimer ??= setTimeout(saveInBackground, SAVE_DELAY_MS);
  };

  const placeTimer = setInterval(() => {
    void rooms
      .getRoom(OUR_ROOM_ID)
      .then((room) => {
        if (room.timeline?.isPlaying) saveInBackground();
      })
      .catch(() => {});
  }, PLACE_SAVE_INTERVAL_MS);
  placeTimer.unref();

  const router = express.Router();
  router.use(async (_req, _res, next) => {
    await ready;
    next();
  });
  const api = createWatchRouter({
    config,
    library,
    onDemand,
    rooms,
    onLibraryChanged: async (movieId) => {
      const room = await rooms.getRoom(OUR_ROOM_ID);
      const movie = await findMovie(movieId);
      if (room.movie?.id === movieId) {
        const updated = movie
          ? await rooms.refreshMovie(OUR_ROOM_ID, movie)
          : await rooms.selectMovie(OUR_ROOM_ID, null);
        io?.to(OUR_ROOM_ID).emit("watch:playback", toPlaybackState(updated));
      }
      if (!movie) await rooms.forgetProgress(OUR_ROOM_ID, movieId);
      io?.to(OUR_ROOM_ID).emit("watch:library");
      saveSoon();
    },
  });
  router.use(api);

  return {
    router,
    attach(httpServer) {
      io = attachWatchSocketServer(httpServer, rooms, Date.now, {
        authorize: (request) => auth.isSignedIn(request.headers.cookie),
        findMovie,
        onRoomChanged: saveSoon,
      });
    },
    async close() {
      clearInterval(placeTimer);
      if (io) await closeWatchSocketServer(io);
      await saveNow().catch((error: unknown) => {
        console.warn("Watch Together: could not save the room", error);
      });
    },
  };
}
