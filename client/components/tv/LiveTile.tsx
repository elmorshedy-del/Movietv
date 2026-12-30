import { useState } from "react";
import type { TvChannelSummary } from "@shared/tv";
import type { OnNow } from "@/lib/guide";
import { brandBackground } from "@/lib/channel-brand";
import { cn } from "@/lib/utils";
import Artwork from "./Artwork";
import ChannelLogo from "./ChannelLogo";
import LiveBadge from "./LiveBadge";

/** The 16:9 picture of a channel: the show that's on, or the channel's own name in its colours. */
export default function LiveTile({
  channel,
  onNow,
  sizes,
  className,
}: {
  channel: TvChannelSummary;
  onNow: OnNow | null;
  sizes: string;
  className?: string;
}) {
  const [failedImage, setFailedImage] = useState<string>();
  const image = onNow?.programme.image;
  const hasArtwork = Boolean(image) && image !== failedImage;

  return (
    <span
      className={cn(
        "@container relative block aspect-video overflow-hidden rounded-xl ring-1 ring-inset ring-white/[0.07]",
        className,
      )}
      style={{ background: brandBackground(channel.id) }}
    >
      {hasArtwork ? (
        <>
          <Artwork
            key={image}
            image={image!}
            sizes={sizes}
            onFail={() => setFailedImage(image)}
            className="absolute inset-0 h-full w-full motion-safe:transition-[opacity,transform] motion-safe:group-hover:scale-[1.04]"
          />
          <span className="absolute inset-0 bg-[linear-gradient(180deg,transparent_38%,rgba(8,4,5,.55)_68%,rgba(8,4,5,.94)_100%)]" />
          <span className="absolute bottom-3 left-3 flex max-w-[60%] drop-shadow-[0_1px_4px_rgba(0,0,0,.8)]">
            <ChannelLogo channel={channel} small className="items-start text-[8.5px] sm:text-[11px]" />
          </span>
        </>
      ) : (
        <>
          <span className="absolute inset-0 flex items-center justify-center px-4 transition-transform duration-500 motion-safe:group-hover:scale-[1.04]">
            <ChannelLogo channel={channel} className="text-[17px] sm:text-[23px]" />
          </span>
        </>
      )}
      {onNow ? (
        <>
          <span className="absolute bottom-3 right-3 hidden text-[13px] sm:block font-medium text-white/90 drop-shadow-[0_1px_3px_rgba(0,0,0,.9)]">
            {onNow.timeLeft}
          </span>
          <span className="absolute inset-x-0 bottom-0 h-[4px] bg-white/20" aria-hidden="true">
            <span className="block h-full bg-[#ef5f73]" style={{ width: `${Math.round(onNow.progress * 100)}%` }} />
          </span>
        </>
      ) : (
        // With no schedule there is no progress bar to say it, so the badge does,
        // unless the tile is so small that it would cover the channel's name.
        <span className="absolute left-3 top-3 hidden @[200px]:flex">
          <LiveBadge />
        </span>
      )}
    </span>
  );
}
