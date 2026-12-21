import express, { type NextFunction, type Request, type Response, type Router } from "express";
import { z } from "zod";
import { OUR_ROOM_ID } from "../../shared/watch/constants";
import type { WatchLibraryMovie, WatchSessionInfo } from "@shared/watch/media";
import type { WatchAuth } from "./auth";
import type { WatchConfig } from "./config";
import { getIceServers } from "./ice";
import { LibraryError, UPLOAD_PART_BYTES, type MovieLibrary } from "./library";
import type { RoomService } from "./room-service";

const MAX_MOVIE_BYTES = 40 * 1024 ** 3;

const titleField = z.string().trim().min(1).max(200);
const uploadSchema = z.object({
  title: titleField,
  fileName: z.string().trim().min(1).max(500),
  byteLength: z.number().int().positive().max(MAX_MOVIE_BYTES),
  durationMs: z.number().int().positive(),
});
const subtitleSchema = z.object({
  language: z.string().trim().min(2).max(10),
  label: z.string().trim().min(1).max(60),
  vtt: z.string().startsWith("WEBVTT").max(3_000_000),
});

interface ApiOptions {
  config: WatchConfig;
  auth: WatchAuth;
  library: MovieLibrary | null;
  rooms: RoomService;
  /** Tells everyone in the room that the shelf, or this movie, changed. */
  onLibraryChanged: (movieId: string) => Promise<void>;
}

export function createWatchRouter({
  config,
  auth,
  library,
  rooms,
  onLibraryChanged,
}: ApiOptions): Router {
  const router = express.Router();
  const json = express.json({ limit: "4mb" });

  router.use((req, res, next) => {
    res.setHeader("Cache-Control", "no-store");
    const origin = req.headers.origin;
    if (req.method !== "GET" && origin) {
      let host: string | null = null;
      try {
        host = new URL(origin).host;
      } catch {
        // An unreadable origin is treated like a foreign one.
      }
      if (host !== req.headers.host) {
        res.status(403).json({ error: "This request came from another site." });
        return;
      }
    }
    next();
  });

  router.get("/session", (req, res) => {
    const info: WatchSessionInfo = {
      hasPasscode: config.passcode !== null,
      hasStorage: library !== null,
      signedIn: auth.isSignedIn(req.headers.cookie),
    };
    res.json(info);
  });

  router.post("/session", json, (req, res) => {
    const passcode = z.object({ passcode: z.string().max(200) }).parse(req.body).passcode;
    const result = auth.signIn(passcode, req.ip ?? "unknown", req.secure);
    if ("cookie" in result) {
      res.setHeader("Set-Cookie", result.cookie);
      res.json({ ok: true });
      return;
    }
    if (result.error === "too-many-attempts") {
      res.status(429).json({ error: "Too many tries. Wait 15 minutes and try again." });
      return;
    }
    res.status(401).json({ error: "That code isn't right." });
  });

  router.delete("/session", (req, res) => {
    res.setHeader("Set-Cookie", auth.signOutCookie(req.secure));
    res.json({ ok: true });
  });

  // Everything below is private to the two of them.
  router.use((req, res, next) => {
    if (auth.isSignedIn(req.headers.cookie)) next();
    else res.status(401).json({ error: "Please enter your code again." });
  });

  router.get("/ice", async (_req, res) => {
    res.json({ iceServers: await getIceServers(config.turn) });
  });

  const shelf = (): MovieLibrary => {
    if (!library) throw new LibraryError(503, "Movie storage isn't connected yet.");
    return library;
  };

  router.get("/movies", async (_req, res) => {
    const { progress } = await rooms.getDurableState(OUR_ROOM_ID);
    const movies: WatchLibraryMovie[] = (await shelf().list()).map((movie) => ({
      ...movie,
      progressSeconds: progress[movie.id] ?? 0,
    }));
    res.json({ movies });
  });

  router.post("/uploads", json, async (req, res) => {
    res.json(await shelf().startUpload(uploadSchema.parse(req.body)));
  });

  router.get("/uploads/:id/parts/:part", async (req, res) => {
    res.json({ url: await shelf().partUrl(req.params.id, Number(req.params.part)) });
  });

  router.put(
    "/uploads/:id/parts/:part",
    express.raw({ type: () => true, limit: UPLOAD_PART_BYTES }),
    async (req: Request<{ id: string; part: string }>, res: Response) => {
      const body = Buffer.isBuffer(req.body) ? req.body : Buffer.alloc(0);
      await shelf().putPart(req.params.id, Number(req.params.part), body);
      res.json({ ok: true });
    },
  );

  router.post("/uploads/:id/finish", async (req, res) => {
    const movie = await shelf().finishUpload(req.params.id);
    await onLibraryChanged(movie.id);
    res.json({ movie });
  });

  router.delete("/uploads/:id", async (req, res) => {
    await shelf().cancelUpload(req.params.id);
    res.json({ ok: true });
  });

  router.patch("/movies/:id", json, async (req, res) => {
    const { title } = z.object({ title: titleField }).parse(req.body);
    const movie = await shelf().rename(req.params.id, title);
    await onLibraryChanged(movie.id);
    res.json({ movie });
  });

  router.delete("/movies/:id", async (req, res) => {
    await shelf().remove(req.params.id);
    await onLibraryChanged(req.params.id);
    res.json({ ok: true });
  });

  router.get("/movies/:id/play", async (req, res) => {
    const playback = await shelf().playback(req.params.id);
    res.json({
      url: "url" in playback ? playback.url : `/api/watch/movies/${req.params.id}/file`,
    });
  });

  router.get("/movies/:id/file", async (req, res) => {
    const playback = await shelf().playback(req.params.id);
    if ("url" in playback) res.redirect(302, playback.url);
    else res.sendFile(playback.file, { dotfiles: "allow" });
  });

  router.put(
    "/movies/:id/poster",
    express.raw({ type: "image/jpeg", limit: "2mb" }),
    async (req: Request<{ id: string }>, res: Response) => {
      const body: unknown = req.body;
      if (!Buffer.isBuffer(body) || body[0] !== 0xff || body[1] !== 0xd8) {
        throw new LibraryError(400, "The cover must be a JPEG picture.");
      }
      const movie = await shelf().setPoster(req.params.id, body);
      await onLibraryChanged(movie.id);
      res.json({ movie });
    },
  );

  router.get("/movies/:id/poster", async (req, res) => {
    const poster = await shelf().poster(req.params.id);
    if (!poster) throw new LibraryError(404, "No cover yet.");
    res.setHeader("Cache-Control", "private, max-age=86400");
    res.type("image/jpeg").send(poster);
  });

  router.post("/movies/:id/subtitles", json, async (req, res) => {
    const movie = await shelf().addSubtitle(req.params.id, subtitleSchema.parse(req.body));
    await onLibraryChanged(movie.id);
    res.json({ movie });
  });

  router.get("/movies/:id/subtitles/:track", async (req, res) => {
    const vtt = await shelf().subtitle(req.params.id, req.params.track);
    if (!vtt) throw new LibraryError(404, "Those subtitles are gone.");
    res.setHeader("Cache-Control", "private, max-age=86400");
    res.type("text/vtt; charset=utf-8").send(vtt);
  });

  router.delete("/movies/:id/subtitles/:track", async (req, res) => {
    const movie = await shelf().removeSubtitle(req.params.id, req.params.track);
    await onLibraryChanged(movie.id);
    res.json({ movie });
  });

  router.use((_req, res) => {
    res.status(404).json({ error: "API endpoint not found" });
  });

  router.use((error: unknown, _req: Request, res: Response, next: NextFunction) => {
    if (res.headersSent) {
      next(error);
      return;
    }
    if (error instanceof LibraryError) {
      res.status(error.status).json({ error: error.message });
    } else if (error instanceof z.ZodError) {
      res.status(400).json({ error: "Some details were missing or not valid." });
    } else if ((error as { type?: string } | null)?.type === "entity.too.large") {
      res.status(413).json({ error: "That file is too large." });
    } else {
      console.error("Watch Together request failed", error);
      res.status(502).json({ error: "Movie storage didn't answer. Try again in a moment." });
    }
  });

  return router;
}
