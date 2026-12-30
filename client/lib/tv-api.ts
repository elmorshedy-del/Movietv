import { useQuery } from "@tanstack/react-query";
import { announceLocked } from "./session";
import type {
  TvChannelsResponse,
  TvGuideResponse,
  TvTimelineResponse,
  TvHomeResponse,
  TvPlaybackResponse,
  TvSectionResponse,
} from "@shared/tv";

async function getJson<T>(path: string, signal?: AbortSignal): Promise<T> {
  const response = await fetch(path, {
    method: "GET",
    cache: "no-store",
    headers: { Accept: "application/json" },
    signal,
  });
  if (response.status === 401) announceLocked();
  const body = await response.json().catch(() => ({}));
  if (!response.ok || body?.ok === false) {
    throw new Error(body?.error || `Request failed with HTTP ${response.status}`);
  }
  return body as T;
}

export function fetchHome(signal?: AbortSignal) {
  return getJson<TvHomeResponse>("/api/tv/home", signal);
}

export function fetchGuide(signal?: AbortSignal) {
  return getJson<TvGuideResponse>("/api/tv/now", signal);
}

export function fetchSection(sectionId: string, signal?: AbortSignal) {
  return getJson<TvSectionResponse>(`/api/tv/section/${encodeURIComponent(sectionId)}`, signal);
}

export function fetchChannels(ids: string[], signal?: AbortSignal) {
  const params = new URLSearchParams({ ids: ids.join(",") });
  return getJson<TvChannelsResponse>(`/api/tv/channels?${params}`, signal);
}

export function fetchPlayback(channelId: string, variant = 0, signal?: AbortSignal) {
  const params = new URLSearchParams({ variant: String(variant) });
  return getJson<TvPlaybackResponse>(
    `/api/tv/channel/${encodeURIComponent(channelId)}?${params}`,
    signal,
  );
}

/** The next few hours on every channel; only asked for where it is shown. */
export function useTimeline(enabled = true) {
  return useQuery({
    queryKey: ["tv", "timeline"],
    queryFn: ({ signal }) => getJson<TvTimelineResponse>("/api/tv/timeline", signal),
    enabled,
    retry: false,
    refetchInterval: (query) => (query.state.data?.ready === false ? 4_000 : 5 * 60_000),
  });
}

export function useSection(sectionId: string) {
  return useQuery({
    queryKey: ["tv", "section", sectionId],
    queryFn: ({ signal }) => fetchSection(sectionId, signal),
    staleTime: 60_000,
  });
}

export function useChannels(ids: string[]) {
  return useQuery({
    queryKey: ["tv", "channels", ids.join(",")],
    queryFn: ({ signal }) => fetchChannels(ids, signal),
    enabled: ids.length > 0,
    staleTime: 60_000,
    // Keeps the shelf in place while one heart is added or removed.
    placeholderData: (previous) => previous,
  });
}
