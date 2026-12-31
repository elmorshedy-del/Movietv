import { useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Clapperboard, Search } from "lucide-react";
import type { WatchCatalogMovie } from "@shared/watch/media";
import Shelf from "@/components/Shelf";
import { cn } from "@/lib/utils";
import { watchApi } from "@/watch/api";
import { formatTime } from "@/watch/format";
import { RoseButton, TextField } from "./ui";

interface CatalogProps {
  /** Asks again when they leave a movie, to know where they stopped. */
  currentMovieId: string | null;
  disabled: boolean;
  onSelect: (movieId: string) => void;
}

const plain = (text: string) =>
  text.normalize("NFKD").toLowerCase().replace(/&/g, "and").replace(/[^a-z0-9]+/g, "");

/** The films from the TV provider: rows by kind, and a search over all of them. */
export default function Catalog({ currentMovieId, disabled, onSelect }: CatalogProps) {
  const [search, setSearch] = useState("");
  const catalog = useQuery({
    queryKey: ["watch", "catalog", currentMovieId],
    queryFn: watchApi.catalog,
    placeholderData: (previous) => previous,
  });
  const wanted = plain(search);
  const found = useMemo(
    () =>
      wanted
        ? (catalog.data ?? [])
            .flatMap(({ movies }) => movies)
            .filter((movie) => plain(`${movie.title} ${movie.year}`).includes(wanted))
        : [],
    [catalog.data, wanted],
  );

  if (catalog.isError && !catalog.data) {
    return (
      <div className="flex flex-wrap items-center gap-4 text-[15px] text-white/70">
        {catalog.error.message}
        <RoseButton quiet onClick={() => void catalog.refetch()}>
          Try again
        </RoseButton>
      </div>
    );
  }

  const card = (movie: WatchCatalogMovie, className?: string) => (
    <MovieCard
      key={movie.id}
      movie={movie}
      disabled={disabled}
      className={className}
      onSelect={() => onSelect(movie.id)}
    />
  );

  return (
    <div className="space-y-9">
      <div className="relative max-w-md">
        <Search className="pointer-events-none absolute left-4 top-3 h-5 w-5 text-white/45" aria-hidden="true" />
        <TextField
          type="search"
          value={search}
          onChange={(event) => setSearch(event.target.value)}
          placeholder="Search movies"
          aria-label="Search movies"
          className="rounded-full pl-12"
        />
      </div>

      {wanted ? (
        found.length ? (
          <div className="grid grid-cols-2 gap-x-4 gap-y-6 min-[480px]:grid-cols-3 sm:grid-cols-4 lg:grid-cols-6">
            {found.map((movie) => card(movie))}
          </div>
        ) : (
          <p className="text-[15px] text-white/65">Nothing called “{search.trim()}”.</p>
        )
      ) : (
        <div className="-mx-5 space-y-9 sm:-mx-7">
          {catalog.data ? (
            catalog.data.map(({ title, movies }) => (
              <Shelf key={title} title={title} count={movies.length}>
                {movies.map((movie) => card(movie, "w-[132px] shrink-0 sm:w-[164px]"))}
              </Shelf>
            ))
          ) : (
            <div className="flex gap-4 overflow-hidden px-5 sm:px-7" aria-hidden="true">
              {Array.from({ length: 8 }, (_, item) => (
                <div
                  key={item}
                  className="aspect-[2/3] w-[132px] shrink-0 animate-pulse rounded-xl bg-white/[0.06] sm:w-[164px]"
                />
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}

function MovieCard({
  movie,
  disabled,
  className,
  onSelect,
}: {
  movie: WatchCatalogMovie;
  disabled: boolean;
  className?: string;
  onSelect: () => void;
}) {
  const [noPoster, setNoPoster] = useState(!movie.posterUrl);
  return (
    <button
      type="button"
      disabled={disabled}
      onClick={onSelect}
      aria-label={`Watch ${movie.title}`}
      className={cn("group min-w-0 text-left focus-visible:outline-none", className)}
    >
      <span className="grid aspect-[2/3] w-full place-items-center overflow-hidden rounded-xl bg-[radial-gradient(circle_at_30%_20%,#5b2a34,#1b1113)] ring-1 ring-white/[0.08] transition group-hover:ring-[#f47f8c] group-focus-visible:ring-2 group-focus-visible:ring-[#f47f8c]">
        {noPoster ? (
          <Clapperboard className="h-9 w-9 text-white/30" strokeWidth={1.4} />
        ) : (
          <img
            src={movie.posterUrl!}
            alt=""
            loading="lazy"
            decoding="async"
            onError={() => setNoPoster(true)}
            className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-[1.03]"
          />
        )}
      </span>
      <span className="mt-2 block truncate text-[15px] font-medium text-white">{movie.title}</span>
      <span className="mt-0.5 block text-[13px] text-white/55">
        {movie.progressSeconds > 30 ? `Continue from ${formatTime(movie.progressSeconds)}` : movie.year}
      </span>
    </button>
  );
}
