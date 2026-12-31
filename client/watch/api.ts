import { announceLocked } from "@/lib/session";
import type {
  WatchCatalogSection,
  WatchInfo,
  WatchLibraryMovie,
  WatchMovie,
  WatchUploadRequest,
  WatchUploadTicket,
} from "@shared/watch/media";

export class WatchApiError extends Error {
  constructor(
    readonly status: number,
    message: string,
  ) {
    super(message);
    this.name = "WatchApiError";
  }
}

async function call<T>(path: string, init: RequestInit = {}): Promise<T> {
  let response: Response;
  try {
    response = await fetch(`/api/watch${path}`, { credentials: "same-origin", ...init });
  } catch (error) {
    if ((error as { name?: string } | null)?.name === "AbortError") throw error;
    throw new WatchApiError(0, "Can't reach the site. Check your connection.");
  }
  if (response.status === 401) announceLocked();
  const data = (await response.json().catch(() => null)) as (T & { error?: string }) | null;
  if (!response.ok || data === null) {
    throw new WatchApiError(
      response.status,
      data?.error ?? "Something went wrong. Try again in a moment.",
    );
  }
  return data;
}

function sendJson<T>(method: string, path: string, body: unknown): Promise<T> {
  return call<T>(path, {
    method,
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
}

export const watchApi = {
  info: () => call<WatchInfo>("/info"),
  iceServers: async () =>
    (await call<{ iceServers: RTCIceServer[] }>("/ice")).iceServers,

  movies: async () => (await call<{ movies: WatchLibraryMovie[] }>("/movies")).movies,
  catalog: async () =>
    (await call<{ sections: WatchCatalogSection[] }>("/catalog")).sections,
  /** Asks for a streaming link; they expire, so ask again if one stops working. */
  playUrl: async (movie: WatchMovie) =>
    (await call<{ url: string }>(movie.videoUrl.replace(/^\/api\/watch/, ""))).url,
  rename: (id: string, title: string) =>
    sendJson<{ movie: WatchMovie }>("PATCH", `/movies/${id}`, { title }),
  remove: (id: string) => call<{ ok: true }>(`/movies/${id}`, { method: "DELETE" }),
  setPoster: (id: string, jpeg: Blob) =>
    call<{ movie: WatchMovie }>(`/movies/${id}/poster`, {
      method: "PUT",
      headers: { "Content-Type": "image/jpeg" },
      body: jpeg,
    }),
  addSubtitle: (id: string, track: { language: string; label: string; vtt: string }) =>
    sendJson<{ movie: WatchMovie }>("POST", `/movies/${id}/subtitles`, track),
  removeSubtitle: (id: string, trackId: string) =>
    call<{ movie: WatchMovie }>(`/movies/${id}/subtitles/${trackId}`, { method: "DELETE" }),

  startUpload: (request: WatchUploadRequest) =>
    sendJson<WatchUploadTicket>("POST", "/uploads", request),
  partUrl: async (id: string, part: number) =>
    (await call<{ url: string | null }>(`/uploads/${id}/parts/${part}`)).url,
  finishUpload: (id: string) =>
    call<{ movie: WatchMovie }>(`/uploads/${id}/finish`, { method: "POST" }),
  cancelUpload: (id: string) =>
    call<{ ok: true }>(`/uploads/${id}`, { method: "DELETE" }),
};
