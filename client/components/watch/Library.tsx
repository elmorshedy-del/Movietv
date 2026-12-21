import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Clapperboard, MoreHorizontal, Plus, X } from "lucide-react";
import { cn } from "@/lib/utils";
import { watchApi } from "@/watch/api";
import { formatLength, formatTime } from "@/watch/format";
import type { MovieUpload } from "@/watch/use-movie-upload";
import AddMovieDialog from "./AddMovieDialog";
import MovieOptionsDialog from "./MovieOptionsDialog";
import { RoseButton, RoundButton } from "./ui";

interface LibraryProps {
  libraryVersion: number;
  currentMovieId: string | null;
  hasStorage: boolean;
  disabled: boolean;
  upload: MovieUpload;
  onSelect: (movieId: string) => void;
}

function timeLeft(seconds: number): string {
  if (!Number.isFinite(seconds)) return "";
  if (seconds < 60) return "less than a minute left";
  const minutes = Math.round(seconds / 60);
  return minutes < 60 ? `${minutes} min left` : `${(minutes / 60).toFixed(1)} h left`;
}

export default function Library({
  libraryVersion,
  currentMovieId,
  hasStorage,
  disabled,
  upload,
  onSelect,
}: LibraryProps) {
  const [adding, setAdding] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const movies = useQuery({
    queryKey: ["watch", "movies", libraryVersion, currentMovieId],
    queryFn: watchApi.movies,
    enabled: hasStorage,
    placeholderData: (previous) => previous,
  });
  const editing = movies.data?.find((movie) => movie.id === editingId);
  const { status } = upload;
  const percent = status ? Math.floor((status.sentBytes / status.totalBytes) * 100) : 0;

  return (
    <section aria-label="Movies" className="p-5 sm:p-6">
      <div className="flex items-center justify-between gap-4">
        <h2 className="font-display text-2xl text-white">
          {currentMovieId ? "Watch something else" : "What are we watching?"}
        </h2>
        {hasStorage ? (
          <RoseButton onClick={() => setAdding(true)} disabled={status?.state === "sending"}>
            <Plus className="h-4 w-4" /> Add a movie
          </RoseButton>
        ) : null}
      </div>

      {status ? (
        <div
          role="status"
          className="mt-5 rounded-2xl border border-white/[0.07] bg-white/[0.04] p-4"
        >
          <div className="flex items-center gap-3">
            <p className="min-w-0 flex-1 truncate text-sm font-medium text-white">
              {status.state === "sending" ? "Uploading" : "Stopped:"} {status.title}
            </p>
            {status.state === "sending" ? (
              <button
                type="button"
                onClick={upload.cancel}
                className="h-9 px-2 text-sm text-white/65 hover:text-white"
              >
                Cancel
              </button>
            ) : (
              <RoundButton label="Close" onClick={upload.dismiss}>
                <X />
              </RoundButton>
            )}
          </div>
          <div
            role="progressbar"
            aria-label="Upload progress"
            aria-valuenow={percent}
            aria-valuemin={0}
            aria-valuemax={100}
            className="mt-2 h-1.5 overflow-hidden rounded-full bg-white/10"
          >
            <div className="h-full rounded-full bg-[#f47f8c]" style={{ width: `${percent}%` }} />
          </div>
          <p className="mt-2 text-sm text-white/60">
            {status.state === "failed"
              ? status.error
              : `${percent}%${
                  status.bytesPerSecond > 0
                    ? ` · ${timeLeft((status.totalBytes - status.sentBytes) / status.bytesPerSecond)}`
                    : ""
                } · keep this page open`}
          </p>
        </div>
      ) : null}

      {!hasStorage ? (
        <p className="mt-5 max-w-prose text-[15px] leading-7 text-white/65">
          Movie storage isn't connected to the site yet. You can already chat and talk here;
          movies will appear once it is.
        </p>
      ) : movies.isError ? (
        <div className="mt-5 flex flex-wrap items-center gap-4 text-[15px] text-white/70">
          {movies.error.message}
          <RoseButton quiet onClick={() => void movies.refetch()}>
            Try again
          </RoseButton>
        </div>
      ) : movies.isPending ? (
        <div className="mt-6 grid grid-cols-2 gap-4 sm:grid-cols-3" aria-hidden>
          {[0, 1, 2].map((item) => (
            <div key={item} className="aspect-video animate-pulse rounded-2xl bg-white/[0.06]" />
          ))}
        </div>
      ) : movies.data.length === 0 ? (
        <div className="mt-6 rounded-2xl border border-dashed border-white/12 px-6 py-12 text-center">
          <Clapperboard className="mx-auto h-9 w-9 text-[#f9a3ac]" strokeWidth={1.4} />
          <p className="mt-3 text-[15px] text-white/70">Your shelf is empty. Add your first movie.</p>
        </div>
      ) : (
        <ul className="mt-6 grid grid-cols-2 gap-x-4 gap-y-6 sm:grid-cols-3">
          {movies.data.map((movie) => {
            const share = movie.progressSeconds / (movie.durationMs / 1000);
            const started = movie.progressSeconds > 30 && share < 0.98;
            const current = movie.id === currentMovieId;
            return (
              <li key={movie.id} className="group min-w-0">
                <button
                  type="button"
                  disabled={disabled || current}
                  onClick={() => {
                    onSelect(movie.id);
                    window.scrollTo({ top: 0, behavior: "smooth" });
                  }}
                  aria-label={`Watch ${movie.title}`}
                  className="relative block aspect-video w-full overflow-hidden rounded-2xl bg-[radial-gradient(circle_at_30%_20%,#5b2a34,#1b1113)] ring-1 ring-white/[0.08] transition hover:ring-[#f47f8c] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#f47f8c] disabled:hover:ring-white/[0.08]"
                >
                  {movie.posterUrl ? (
                    <img
                      src={movie.posterUrl}
                      alt=""
                      loading="lazy"
                      className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-[1.03]"
                    />
                  ) : (
                    <Clapperboard
                      className="mx-auto h-9 w-9 text-white/30"
                      strokeWidth={1.4}
                    />
                  )}
                  {current ? (
                    <span className="absolute left-2 top-2 rounded-full bg-[#e8707f] px-2.5 py-1 text-xs font-semibold text-[#1c0a0d]">
                      On now
                    </span>
                  ) : null}
                  {started ? (
                    <span className="absolute inset-x-0 bottom-0 h-1 bg-black/60">
                      <span
                        className="block h-full bg-[#f47f8c]"
                        style={{ width: `${share * 100}%` }}
                      />
                    </span>
                  ) : null}
                </button>
                <div className="mt-2 flex items-start gap-1">
                  <div className="min-w-0 flex-1">
                    <p className={cn("truncate text-[15px] font-medium text-white")}>
                      {movie.title}
                    </p>
                    <p className="mt-0.5 text-[13px] text-white/55">
                      {started && !current
                        ? `Continue from ${formatTime(movie.progressSeconds)}`
                        : formatLength(movie.durationMs)}
                    </p>
                  </div>
                  <RoundButton
                    label={`Options for ${movie.title}`}
                    className="-mr-2 text-white/60"
                    onClick={() => setEditingId(movie.id)}
                  >
                    <MoreHorizontal />
                  </RoundButton>
                </div>
              </li>
            );
          })}
        </ul>
      )}

      <AddMovieDialog open={adding} onOpenChange={setAdding} onStart={upload.start} />
      {editing ? (
        <MovieOptionsDialog
          key={editing.id}
          movie={editing}
          onClose={() => setEditingId(null)}
        />
      ) : null}
    </section>
  );
}
