import { Play } from "lucide-react";
import { Link } from "react-router-dom";
import type { TvChannelSummary } from "@shared/tv";
import { formatRange, type OnNow } from "@/lib/guide";
import Artwork from "./Artwork";
import ChannelLogo from "./ChannelLogo";
import LiveBadge from "./LiveBadge";
import ProgressBar from "./ProgressBar";

export interface Feature {
  channel: TvChannelSummary;
  onNow: OnNow;
}

/** One live show, large. A card on phones; on wide screens it fills the right of the greeting. */
export default function Billboard({ channel, onNow }: Feature) {
  const { programme, progress, timeLeft } = onNow;
  return (
    <Link
      to={`/watch/${encodeURIComponent(channel.id)}`}
      data-tv-billboard
      className="group relative block overflow-hidden rounded-2xl bg-[#1c1214] outline-none focus-visible:ring-2 focus-visible:ring-[#f47f8c] lg:absolute lg:inset-y-0 lg:right-0 lg:w-[66%] lg:rounded-none lg:bg-transparent"
    >
      {/* Starts a pixel in, or a thin line of it shows beside the shade above it. */}
      <Artwork
        key={programme.image}
        image={programme.image!}
        sizes="(min-width: 1024px) 66vw, 100vw"
        className="aspect-video w-full lg:absolute lg:inset-y-0 lg:right-0 lg:aspect-auto lg:h-full lg:w-[calc(100%-1px)] lg:object-[50%_25%]"
      />
      <span className="absolute inset-0 hidden lg:block lg:bg-[linear-gradient(90deg,#0d090a_0%,rgba(13,9,10,.7)_22%,transparent_52%),linear-gradient(180deg,rgba(13,9,10,.25)_0%,transparent_30%,rgba(13,9,10,.8)_76%,#0d090a_99%)]" />
      <span className="flex items-end gap-4 p-4 sm:p-5 lg:absolute lg:bottom-0 lg:right-[max(28px,calc((100vw-1167px)/2))] lg:w-[430px] lg:p-0 lg:pb-9">
        <span className="min-w-0 flex-1">
          <span className="flex items-center gap-2.5 text-[14px] font-medium text-white/85">
            <LiveBadge />
            <span className="sr-only">{channel.label}</span>
            <ChannelLogo channel={channel} className="text-[10px]" />
          </span>
          <span className="mt-2 line-clamp-2 text-[22px] font-semibold leading-7 text-white lg:text-[26px] lg:leading-8">
            {programme.title}
          </span>
          <span className="mt-1 block text-[14px] text-white/75">
            {formatRange(programme)} · {timeLeft}
          </span>
          <ProgressBar value={progress} className="mt-3 bg-white/25" />
        </span>
        <span className="grid h-14 w-14 shrink-0 place-items-center rounded-full bg-white text-[#1c0a0d] transition-transform duration-200 motion-safe:group-hover:scale-105">
          <Play className="ml-0.5 h-6 w-6 fill-current" aria-hidden="true" />
        </span>
      </span>
    </Link>
  );
}
