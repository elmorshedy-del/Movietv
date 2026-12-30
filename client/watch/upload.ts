import type { WatchMovie } from "@shared/watch/media";
import { watchApi, WatchApiError } from "./api";

const PARALLEL_PARTS = 3;
const MAX_TRIES = 6;

export interface MovieProbe {
  durationMs: number;
  poster: Blob | null;
}

function waitFor(
  video: HTMLVideoElement,
  event: "loadedmetadata" | "seeked",
  timeoutMs: number,
): Promise<void> {
  return new Promise((resolve, reject) => {
    const cleanUp = () => {
      window.clearTimeout(timer);
      video.removeEventListener(event, done);
      video.removeEventListener("error", failed);
    };
    const done = () => {
      cleanUp();
      resolve();
    };
    const failed = () => {
      cleanUp();
      reject(new Error("unplayable"));
    };
    const timer = window.setTimeout(failed, timeoutMs);
    video.addEventListener(event, done);
    video.addEventListener("error", failed);
  });
}

/** Opens the file on this device to learn its length and pick a cover frame. */
export async function probeMovie(file: File): Promise<MovieProbe> {
  const url = URL.createObjectURL(file);
  const video = document.createElement("video");
  video.muted = true;
  video.playsInline = true;
  video.preload = "auto";
  try {
    const loaded = waitFor(video, "loadedmetadata", 20_000);
    video.src = url;
    await loaded.catch(() => {
      throw new Error("This browser can't open that movie, so it wouldn't play here either.");
    });
    if (!Number.isFinite(video.duration) || video.duration <= 0) {
      throw new Error("That movie doesn't say how long it is, so it can't be kept in sync.");
    }
    const durationMs = Math.round(video.duration * 1000);
    const poster = await grabPoster(video).catch(() => null);
    return { durationMs, poster };
  } finally {
    video.removeAttribute("src");
    video.load();
    URL.revokeObjectURL(url);
  }
}

async function grabPoster(video: HTMLVideoElement): Promise<Blob | null> {
  if (!video.videoWidth) return null;
  const canvas = document.createElement("canvas");
  canvas.width = 640;
  canvas.height = Math.round((640 * video.videoHeight) / video.videoWidth);
  const context = canvas.getContext("2d", { willReadFrequently: true });
  if (!context) return null;

  // Movies are full of dark moments; try a few before settling for one.
  for (const part of [0.12, 0.25, 0.4]) {
    const seeked = waitFor(video, "seeked", 8_000);
    video.currentTime = video.duration * part;
    await seeked;
    context.drawImage(video, 0, 0, canvas.width, canvas.height);
    const { data } = context.getImageData(0, 0, canvas.width, canvas.height);
    let light = 0;
    for (let i = 0; i < data.length; i += 400) light += data[i]! + data[i + 1]! + data[i + 2]!;
    if (light / (data.length / 400) / 3 > 40) break;
  }
  return new Promise((resolve) => canvas.toBlob(resolve, "image/jpeg", 0.82));
}

class PartError extends Error {
  constructor(readonly status: number) {
    super(`part failed with ${status}`);
  }
}

/** XMLHttpRequest, because fetch cannot report how much has been sent. */
function sendPart(
  url: string,
  part: Blob,
  signal: AbortSignal,
  onSent: (bytes: number) => void,
): Promise<void> {
  return new Promise((resolve, reject) => {
    const request = new XMLHttpRequest();
    const abort = () => request.abort();
    const finish = (action: () => void) => {
      signal.removeEventListener("abort", abort);
      action();
    };
    request.open("PUT", url);
    request.upload.onprogress = (event) => onSent(event.loaded);
    request.onload = () =>
      finish(() =>
        request.status >= 200 && request.status < 300
          ? resolve()
          : reject(new PartError(request.status)),
      );
    request.onerror = () => finish(() => reject(new PartError(0)));
    request.onabort = () =>
      finish(() => reject(new DOMException("Upload stopped", "AbortError")));
    signal.addEventListener("abort", abort);
    if (signal.aborted) abort();
    else request.send(part);
  });
}

function pauseFor(ms: number, signal: AbortSignal): Promise<void> {
  return new Promise((resolve, reject) => {
    const timer = window.setTimeout(resolve, ms);
    signal.addEventListener(
      "abort",
      () => {
        window.clearTimeout(timer);
        reject(new DOMException("Upload stopped", "AbortError"));
      },
      { once: true },
    );
  });
}

export interface UploadOptions {
  file: File;
  title: string;
  probe: MovieProbe;
  signal: AbortSignal;
  onStarted: (movieId: string) => void;
  onProgress: (sentBytes: number) => void;
}

/**
 * Sends the movie in pieces, straight to storage. A dropped connection costs
 * one piece, and choosing the same file again later carries on from there.
 */
export async function uploadMovie({
  file,
  title,
  probe,
  signal,
  onStarted,
  onProgress,
}: UploadOptions): Promise<WatchMovie> {
  const ticket = await watchApi.startUpload({
    title,
    fileName: file.name,
    byteLength: file.size,
    durationMs: probe.durationMs,
  });
  onStarted(ticket.movieId);

  const partBlob = (part: number) =>
    file.slice((part - 1) * ticket.partSize, part * ticket.partSize);
  const sent = new Map(ticket.doneParts.map((part) => [part, partBlob(part).size]));
  const reportProgress = () =>
    onProgress([...sent.values()].reduce((total, bytes) => total + bytes, 0));
  reportProgress();

  const waiting: number[] = [];
  for (let part = 1; part <= ticket.partCount; part += 1) {
    if (!sent.has(part)) waiting.push(part);
  }

  let direct = true;
  const sendOnce = async (part: number) => {
    const blob = partBlob(part);
    const onSent = (bytes: number) => {
      sent.set(part, Math.min(bytes, blob.size));
      reportProgress();
    };
    const throughServer = `/api/watch/uploads/${ticket.movieId}/parts/${part}`;
    const link = direct ? await watchApi.partUrl(ticket.movieId, part) : null;
    if (!link) {
      await sendPart(throughServer, blob, signal, onSent);
    } else {
      try {
        await sendPart(link, blob, signal, onSent);
      } catch (error) {
        // No answer at all usually means the storage won't take browser uploads
        // directly. If our own server gets the piece through, stay with it.
        if (!(error instanceof PartError) || error.status !== 0) throw error;
        await sendPart(throughServer, blob, signal, onSent);
        direct = false;
      }
    }
    sent.set(part, blob.size);
    reportProgress();
  };

  const worker = async () => {
    for (let part = waiting.shift(); part !== undefined; part = waiting.shift()) {
      for (let attempt = 1; ; attempt += 1) {
        try {
          await sendOnce(part);
          break;
        } catch (error) {
          sent.delete(part);
          if (signal.aborted) throw error;
          const status =
            error instanceof PartError || error instanceof WatchApiError ? error.status : 0;
          const hopeless = status === 401 || status === 404;
          if (attempt >= MAX_TRIES || hopeless) {
            throw new Error(
              status === 401
                ? "You were signed out. Enter the password, then choose the same file to carry on."
                : "The connection kept dropping. Choose the same file again to carry on from here.",
            );
          }
          await pauseFor(Math.min(20_000, 1_000 * 2 ** attempt), signal);
        }
      }
    }
  };
  await Promise.all(Array.from({ length: PARALLEL_PARTS }, worker));

  const { movie } = await watchApi.finishUpload(ticket.movieId);
  if (probe.poster) await watchApi.setPoster(movie.id, probe.poster).catch(() => {});
  return movie;
}
