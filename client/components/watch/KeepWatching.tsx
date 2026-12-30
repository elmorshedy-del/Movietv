import { Clapperboard, Play } from "lucide-react";
import type { WatchRoom } from "@/watch/use-watch-room";
import { formatTime } from "@/watch/format";
import { RoseButton } from "./ui";

/** The movie that is already open: one of them joins it, or goes on with it. */
export default function KeepWatching({ room, onWatch }: { room: WatchRoom; onWatch: () => void }) {
  const movie = room.playback?.movie;
  if (!movie) return null;
  const place = room.playback?.timeline?.mediaTimeSeconds ?? 0;
  const waitingForYou = Boolean(room.partner?.connected && room.partner.mediaReady);
  return (
    <section
      aria-label={waitingForYou ? "Join the movie" : "Keep watching"}
      className="grid items-center gap-5 overflow-hidden rounded-[22px] bg-white/[0.04] ring-1 ring-white/[0.07] sm:grid-cols-[minmax(0,1.15fr)_minmax(0,1fr)] sm:gap-8"
    >
      <button
        type="button"
        tabIndex={-1}
        aria-hidden="true"
        onClick={onWatch}
        className="grid aspect-video w-full place-items-center overflow-hidden bg-[radial-gradient(circle_at_30%_20%,#5b2a34,#1b1113)]"
      >
        {movie.posterUrl ? (
          <img src={movie.posterUrl} alt="" className="h-full w-full object-cover" />
        ) : (
          <Clapperboard className="h-10 w-10 text-white/30" strokeWidth={1.4} />
        )}
      </button>
      <div className="min-w-0 px-5 pb-6 sm:px-0 sm:py-6 sm:pr-8">
        <p className="text-[15px] text-[#f9a3ac]">{waitingForYou ? "Waiting for you" : "Keep watching"}</p>
        <h2 className="mt-1 line-clamp-2 font-display text-[28px] leading-tight text-[#f8f1ec] lg:text-[38px]">
          {movie.title}
        </h2>
        <RoseButton className="mt-5 h-12 px-6 text-[15px]" onClick={onWatch}>
          <Play className="h-4 w-4 fill-current" />
          {waitingForYou ? "Join" : place > 30 ? `Continue from ${formatTime(place)}` : "Watch"}
        </RoseButton>
      </div>
    </section>
  );
}
