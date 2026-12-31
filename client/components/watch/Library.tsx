import { useState, type ReactNode } from "react";
import { useQuery } from "@tanstack/react-query";
import { Clapperboard, MoreHorizontal, Plus } from "lucide-react";
import { watchApi } from "@/watch/api";
import { formatLength, formatTime } from "@/watch/format";
import type { MovieUpload } from "@/watch/use-movie-upload";
import AddMovieDialog from "./AddMovieDialog";
import Catalog from "./Catalog";
import MovieOptionsDialog from "./MovieOptionsDialog";
import { RoseButton, RoundButton } from "./ui";

interface LibraryProps {
  /** Shown beside the title. */
  beside: ReactNode;
  /** Shown above the shelf. */
  children?: ReactNode;
  libraryVersion: number;
  currentMovieId: string | null;
  hasStorage: boolean;
  hasCatalog: boolean;
  disabled: boolean;
  upload: MovieUpload;
  onSelect: (movieId: string) => void;
}

export default function Library({
  beside,
  children,
  libraryVersion,
  currentMovieId,
  hasStorage,
  hasCatalog,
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
  const sending = upload.status?.state === "sending";

  return (
    <section aria-label="Movies" className="min-w-0">
      <div className="flex flex-wrap items-center gap-x-2.5 gap-y-3 sm:gap-x-4">
        <h1 className="mr-auto basis-full font-display text-[30px] leading-tight text-[#f8f1ec] sm:basis-auto lg:text-[40px]">
          What are we watching?
        </h1>
        {beside}
        {hasStorage ? (
          <RoseButton onClick={() => setAdding(true)} disabled={sending}>
            <Plus className="h-4 w-4" /> Add a movie
          </RoseButton>
        ) : null}
      </div>

      <div className="mt-6 space-y-6 empty:hidden">{children}</div>

      {hasCatalog && !movies.data?.length ? null : !hasStorage ? (
        <p className="mt-5 max-w-prose text-[15px] leading-7 text-white/65">
          The site has nowhere to keep movies yet.
        </p>
      ) : movies.isError ? (
        <div className="mt-5 flex flex-wrap items-center gap-4 text-[15px] text-white/70">
          {movies.error.message}
          <RoseButton quiet onClick={() => void movies.refetch()}>
            Try again
          </RoseButton>
        </div>
      ) : movies.isPending ? (
        <div className="mt-6 grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-4" aria-hidden>
          {[0, 1, 2].map((item) => (
            <div key={item} className="aspect-video animate-pulse rounded-2xl bg-white/[0.06]" />
          ))}
        </div>
      ) : movies.data.length === 0 ? (
        <button
          type="button"
          onClick={() => setAdding(true)}
          disabled={sending}
          className="mt-6 block w-full rounded-[22px] border border-dashed border-white/15 px-6 py-16 text-center transition-colors hover:border-[#f47f8c]/70 focus-visible:border-[#f47f8c] focus-visible:outline-none disabled:hover:border-white/15 lg:py-24"
        >
          <Clapperboard className="mx-auto h-10 w-10 text-[#f9a3ac]" strokeWidth={1.4} />
          <span className="mt-4 block text-[17px] text-white">No movies yet</span>
          <span className="mt-1 block text-[15px] text-white/60">
            {sending ? "The first one is on its way." : "Add one from your computer or phone."}
          </span>
        </button>
      ) : (
        <>
          {hasCatalog ? (
            <h2 className="mt-9 font-display text-[24px] leading-tight text-[#f8f1ec] sm:text-[28px]">
              Your movies
            </h2>
          ) : null}
          <ul className="mt-6 grid grid-cols-2 gap-x-4 gap-y-6 sm:grid-cols-3 lg:grid-cols-4 lg:gap-x-5">
            {movies.data.map((movie) => {
              const share = movie.progressSeconds / (movie.durationMs / 1000);
              const started = movie.progressSeconds > 30 && share < 0.98;
              return (
                <li key={movie.id} className="group min-w-0">
                  <button
                    type="button"
                    disabled={disabled}
                    onClick={() => onSelect(movie.id)}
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
                      <Clapperboard className="mx-auto h-9 w-9 text-white/30" strokeWidth={1.4} />
                    )}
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
                      <p className="truncate text-[15px] font-medium text-white">{movie.title}</p>
                      <p className="mt-0.5 text-[13px] text-white/55">
                        {started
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
        </>
      )}

      {hasCatalog ? (
        <div className="mt-8">
          <Catalog currentMovieId={currentMovieId} disabled={disabled} onSelect={onSelect} />
        </div>
      ) : null}

      <AddMovieDialog open={adding} onOpenChange={setAdding} onStart={upload.start} />
      {editing ? (
        <MovieOptionsDialog key={editing.id} movie={editing} onClose={() => setEditingId(null)} />
      ) : null}
    </section>
  );
}
