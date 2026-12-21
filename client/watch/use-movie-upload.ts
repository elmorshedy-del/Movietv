import { useCallback, useEffect, useRef, useState } from "react";
import { watchApi } from "./api";
import { uploadMovie, type MovieProbe } from "./upload";

export interface UploadStatus {
  title: string;
  totalBytes: number;
  sentBytes: number;
  /** Average over the last few seconds; 0 until known. */
  bytesPerSecond: number;
  state: "sending" | "failed";
  error?: string;
}

export interface MovieUpload {
  status: UploadStatus | null;
  start: (file: File, title: string, probe: MovieProbe) => void;
  cancel: () => void;
  dismiss: () => void;
}

/** Keeps one upload going in the background while the couple does other things. */
export function useMovieUpload(onDone: (title: string) => void): MovieUpload {
  const [status, setStatus] = useState<UploadStatus | null>(null);
  const running = useRef<{ controller: AbortController; movieId: string | null } | null>(null);
  const onDoneRef = useRef(onDone);
  onDoneRef.current = onDone;

  const start = useCallback((file: File, title: string, probe: MovieProbe) => {
    if (running.current) return;
    const upload = { controller: new AbortController(), movieId: null as string | null };
    running.current = upload;
    const speed: { atMs: number; bytes: number }[] = [];
    setStatus({
      title,
      totalBytes: file.size,
      sentBytes: 0,
      bytesPerSecond: 0,
      state: "sending",
    });

    uploadMovie({
      file,
      title,
      probe,
      signal: upload.controller.signal,
      onStarted: (movieId) => {
        upload.movieId = movieId;
      },
      onProgress: (sentBytes) => {
        const now = Date.now();
        speed.push({ atMs: now, bytes: sentBytes });
        while (speed.length > 2 && now - speed[0]!.atMs > 8_000) speed.shift();
        const first = speed[0]!;
        const seconds = (now - first.atMs) / 1000;
        const bytesPerSecond =
          seconds > 1 ? Math.max(0, (sentBytes - first.bytes) / seconds) : 0;
        setStatus((current) => current && { ...current, sentBytes, bytesPerSecond });
      },
    })
      .then(() => {
        setStatus(null);
        onDoneRef.current(title);
      })
      .catch((error: unknown) => {
        if (upload.controller.signal.aborted) return;
        // Stop the pieces still on their way; what arrived is kept for next time.
        upload.controller.abort();
        setStatus(
          (current) =>
            current && {
              ...current,
              state: "failed",
              error: error instanceof Error ? error.message : "The upload stopped.",
            },
        );
      })
      .finally(() => {
        if (running.current === upload) running.current = null;
      });
  }, []);

  const cancel = useCallback(() => {
    const upload = running.current;
    upload?.controller.abort();
    if (upload?.movieId) void watchApi.cancelUpload(upload.movieId).catch(() => {});
    setStatus(null);
  }, []);

  const dismiss = useCallback(() => setStatus(null), []);

  const sending = status?.state === "sending";
  useEffect(() => {
    if (!sending) return;
    const warn = (event: BeforeUnloadEvent) => event.preventDefault();
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [sending]);

  useEffect(() => () => running.current?.controller.abort(), []);

  return { status, start, cancel, dismiss };
}
