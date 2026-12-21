import { randomBytes } from "node:crypto";
import type {
  WatchMovie,
  WatchUploadRequest,
  WatchUploadTicket,
} from "@shared/watch/media";
import type { MediaStorage } from "./storage";

export const UPLOAD_PART_BYTES = 16 * 1024 * 1024;
const VIDEO_TYPE = "video/mp4";

interface StoredSubtitle {
  id: string;
  language: string;
  label: string;
}

interface StoredMovie {
  id: string;
  title: string;
  addedAtMs: number;
  durationMs: number;
  byteLength: number;
  hasPoster: boolean;
  subtitles: StoredSubtitle[];
}

interface PendingUpload extends WatchUploadRequest {
  movieId: string;
  uploadId: string;
  startedAtMs: number;
}

export class LibraryError extends Error {
  constructor(
    readonly status: number,
    message: string,
  ) {
    super(message);
    this.name = "LibraryError";
  }
}

const movieDir = (id: string) => `movies/${id}/`;
const videoKey = (id: string) => `movies/${id}/video.mp4`;
const detailsKey = (id: string) => `movies/${id}/movie.json`;
const posterKey = (id: string) => `movies/${id}/poster.jpg`;
const subtitleKey = (id: string, subtitleId: string) => `movies/${id}/${subtitleId}.vtt`;
const pendingKey = (id: string) => `uploads/${id}/upload.json`;
const pendingDir = (id: string) => `uploads/${id}/`;

function newId(): string {
  return randomBytes(12).toString("hex");
}

function toWatchMovie(movie: StoredMovie): WatchMovie {
  const base = `/api/watch/movies/${movie.id}`;
  return {
    id: movie.id,
    title: movie.title,
    posterUrl: movie.hasPoster ? `${base}/poster` : null,
    videoUrl: `${base}/play`,
    durationMs: movie.durationMs,
    subtitles: movie.subtitles.map((track) => ({
      ...track,
      url: `${base}/subtitles/${track.id}`,
    })),
    fingerprint: {
      assetId: movie.id,
      assetVersion: "v1",
      expectedDurationMs: movie.durationMs,
      byteLength: movie.byteLength,
    },
  };
}

/**
 * The couple's movie shelf. Each movie is a folder in storage with its own
 * details file, so the bucket itself is the database and nothing is lost when
 * the server restarts.
 */
export class MovieLibrary {
  private movies: Promise<Map<string, StoredMovie>> | null = null;
  private corsReady = false;

  constructor(
    private readonly storage: MediaStorage,
    private readonly nowMs: () => number = Date.now,
  ) {}

  private load(): Promise<Map<string, StoredMovie>> {
    this.movies ??= this.readAll().catch((error) => {
      this.movies = null;
      throw error;
    });
    return this.movies;
  }

  private async readAll(): Promise<Map<string, StoredMovie>> {
    const keys = (await this.storage.list("movies/")).filter((key) =>
      key.endsWith("/movie.json"),
    );
    const movies = await Promise.all(keys.map((key) => this.readJson<StoredMovie>(key)));
    return new Map(
      movies
        .filter((movie): movie is StoredMovie => movie !== null)
        .map((movie) => [movie.id, movie]),
    );
  }

  private async readJson<T>(key: string): Promise<T | null> {
    const body = await this.storage.get(key);
    return body ? (JSON.parse(body.toString("utf8")) as T) : null;
  }

  private writeJson(key: string, value: unknown): Promise<void> {
    return this.storage.put(key, JSON.stringify(value), "application/json");
  }

  private async require(id: string): Promise<StoredMovie> {
    const movie = (await this.load()).get(id);
    if (!movie) throw new LibraryError(404, "That movie is no longer here.");
    return movie;
  }

  private async save(movie: StoredMovie): Promise<WatchMovie> {
    await this.writeJson(detailsKey(movie.id), movie);
    (await this.load()).set(movie.id, movie);
    return toWatchMovie(movie);
  }

  async list(): Promise<(WatchMovie & { addedAtMs: number })[]> {
    return [...(await this.load()).values()]
      .sort((a, b) => b.addedAtMs - a.addedAtMs)
      .map((movie) => ({ ...toWatchMovie(movie), addedAtMs: movie.addedAtMs }));
  }

  async find(id: string): Promise<WatchMovie | null> {
    const movie = (await this.load()).get(id);
    return movie ? toWatchMovie(movie) : null;
  }

  private async pendingUploads(): Promise<PendingUpload[]> {
    const keys = (await this.storage.list("uploads/")).filter((key) =>
      key.endsWith("/upload.json"),
    );
    const pending = await Promise.all(keys.map((key) => this.readJson<PendingUpload>(key)));
    return pending.filter((upload): upload is PendingUpload => upload !== null);
  }

  private async requirePending(movieId: string): Promise<PendingUpload> {
    const pending = await this.readJson<PendingUpload>(pendingKey(movieId));
    if (!pending) throw new LibraryError(404, "That upload has already ended.");
    return pending;
  }

  private expectedPartSize(upload: PendingUpload, partNumber: number): number {
    const partCount = Math.ceil(upload.byteLength / UPLOAD_PART_BYTES);
    if (!Number.isInteger(partNumber) || partNumber < 1 || partNumber > partCount) {
      throw new LibraryError(400, "Unknown upload part.");
    }
    return partNumber < partCount
      ? UPLOAD_PART_BYTES
      : upload.byteLength - (partCount - 1) * UPLOAD_PART_BYTES;
  }

  private async doneParts(upload: PendingUpload): Promise<number[]> {
    const stored = await this.storage.listParts(videoKey(upload.movieId), upload.uploadId);
    return stored
      .filter((part) => part.size === this.expectedPartSize(upload, part.partNumber))
      .map((part) => part.partNumber);
  }

  /** Starts an upload, or picks up the same file where it stopped. */
  async startUpload(request: WatchUploadRequest): Promise<WatchUploadTicket> {
    if (!this.corsReady) {
      this.corsReady = true;
      await this.storage.allowBrowserUploads().catch((error: unknown) => {
        // Uploads still work through the server, only less directly.
        this.corsReady = false;
        console.warn("Watch Together: could not allow direct uploads", error);
      });
    }

    const partCount = Math.ceil(request.byteLength / UPLOAD_PART_BYTES);
    const unfinished = (await this.pendingUploads()).find(
      (upload) =>
        upload.fileName === request.fileName && upload.byteLength === request.byteLength,
    );
    if (unfinished) {
      try {
        const doneParts = await this.doneParts(unfinished);
        await this.writeJson(pendingKey(unfinished.movieId), {
          ...unfinished,
          title: request.title,
        });
        return {
          movieId: unfinished.movieId,
          partSize: UPLOAD_PART_BYTES,
          partCount,
          doneParts,
        };
      } catch {
        // The storage dropped the half-finished file; begin again below.
        await this.storage.removeAll(pendingDir(unfinished.movieId));
      }
    }

    const movieId = newId();
    const uploadId = await this.storage.startUpload(videoKey(movieId), VIDEO_TYPE);
    const pending: PendingUpload = {
      ...request,
      movieId,
      uploadId,
      startedAtMs: this.nowMs(),
    };
    await this.writeJson(pendingKey(movieId), pending);
    return { movieId, partSize: UPLOAD_PART_BYTES, partCount, doneParts: [] };
  }

  async partUrl(movieId: string, partNumber: number): Promise<string | null> {
    const pending = await this.requirePending(movieId);
    this.expectedPartSize(pending, partNumber);
    return this.storage.partUrl(videoKey(movieId), pending.uploadId, partNumber);
  }

  async putPart(movieId: string, partNumber: number, body: Buffer): Promise<void> {
    const pending = await this.requirePending(movieId);
    if (body.length !== this.expectedPartSize(pending, partNumber)) {
      throw new LibraryError(400, "That piece of the movie arrived incomplete.");
    }
    await this.storage.putPart(videoKey(movieId), pending.uploadId, partNumber, body);
  }

  async finishUpload(movieId: string): Promise<WatchMovie> {
    const pending = await this.requirePending(movieId);
    const partCount = Math.ceil(pending.byteLength / UPLOAD_PART_BYTES);
    const done = await this.doneParts(pending);
    if (done.length !== partCount) {
      throw new LibraryError(409, "Some pieces of the movie are missing. Try again.");
    }
    await this.storage.finishUpload(videoKey(movieId), pending.uploadId);
    const movie = await this.save({
      id: movieId,
      title: pending.title,
      addedAtMs: this.nowMs(),
      durationMs: pending.durationMs,
      byteLength: pending.byteLength,
      hasPoster: false,
      subtitles: [],
    });
    await this.storage.removeAll(pendingDir(movieId));
    return movie;
  }

  async cancelUpload(movieId: string): Promise<void> {
    const pending = await this.requirePending(movieId);
    await this.storage.abortUpload(videoKey(movieId), pending.uploadId);
    await this.storage.removeAll(pendingDir(movieId));
  }

  async rename(id: string, title: string): Promise<WatchMovie> {
    return this.save({ ...(await this.require(id)), title });
  }

  async remove(id: string): Promise<void> {
    await this.require(id);
    await this.storage.removeAll(movieDir(id));
    (await this.load()).delete(id);
  }

  async setPoster(id: string, jpeg: Buffer): Promise<WatchMovie> {
    const movie = await this.require(id);
    await this.storage.put(posterKey(id), jpeg, "image/jpeg");
    return this.save({ ...movie, hasPoster: true });
  }

  async poster(id: string): Promise<Buffer | null> {
    await this.require(id);
    return this.storage.get(posterKey(id));
  }

  async addSubtitle(
    id: string,
    track: { language: string; label: string; vtt: string },
  ): Promise<WatchMovie> {
    const movie = await this.require(id);
    const subtitleId = newId();
    await this.storage.put(subtitleKey(id, subtitleId), track.vtt, "text/vtt");
    return this.save({
      ...movie,
      subtitles: [
        ...movie.subtitles,
        { id: subtitleId, language: track.language, label: track.label },
      ],
    });
  }

  async subtitle(id: string, subtitleId: string): Promise<Buffer | null> {
    const movie = await this.require(id);
    if (!movie.subtitles.some((track) => track.id === subtitleId)) return null;
    return this.storage.get(subtitleKey(id, subtitleId));
  }

  async removeSubtitle(id: string, subtitleId: string): Promise<WatchMovie> {
    const movie = await this.require(id);
    if (movie.subtitles.some((track) => track.id === subtitleId)) {
      await this.storage.removeAll(subtitleKey(id, subtitleId));
    }
    return this.save({
      ...movie,
      subtitles: movie.subtitles.filter((track) => track.id !== subtitleId),
    });
  }

  /** A direct link to the bucket, or the file on this machine. */
  async playback(id: string): Promise<{ url: string } | { file: string }> {
    await this.require(id);
    const url = await this.storage.playUrl(videoKey(id));
    if (url) return { url };
    const file = this.storage.localPath(videoKey(id));
    if (!file) throw new LibraryError(500, "The movie file cannot be reached.");
    return { file };
  }
}
