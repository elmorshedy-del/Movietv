export interface WatchSubtitleTrack {
  id: string;
  language: string;
  label: string;
  url: string;
  isDefault?: boolean;
}

export interface MediaFingerprint {
  assetId: string;
  assetVersion: string;
  expectedDurationMs: number;
  byteLength?: number;
  etag?: string;
}

/**
 * V1 movie playback contract.
 *
 * Watch Together deliberately starts with one progressive MP4 asset plus
 * local WebVTT subtitle tracks. Room/synchronization state must refer to the
 * immutable fingerprint rather than trusting a title or mutable URL.
 */
export interface WatchMovie {
  id: string;
  title: string;
  posterUrl?: string | null;
  /** API path that hands out a short-lived streaming link, not the file. */
  videoUrl: string;
  durationMs: number;
  subtitles: WatchSubtitleTrack[];
  fingerprint: MediaFingerprint;
}

/** A movie as listed in the library, with where the couple left off. */
export interface WatchLibraryMovie extends WatchMovie {
  addedAtMs: number;
  progressSeconds: number;
}

export interface WatchUploadRequest {
  title: string;
  fileName: string;
  byteLength: number;
  durationMs: number;
}

export interface WatchUploadTicket {
  movieId: string;
  partSize: number;
  partCount: number;
  /** Parts already stored, so an interrupted upload can carry on. */
  doneParts: number[];
}

export interface WatchSessionInfo {
  hasPasscode: boolean;
  hasStorage: boolean;
  signedIn: boolean;
}
