import { useState } from "react";
import type { TvChannelSummary } from "@shared/tv";
import type { OnNow } from "@/lib/guide";
import { cn } from "@/lib/utils";
import Artwork from "./Artwork";
import ChannelLogo, { useChannelLogo } from "./ChannelLogo";
import LiveBadge from "./LiveBadge";

/** The 16:9 picture of a channel: the show that's on, or the channel's own logo. */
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
  const logo = useChannelLogo(channel);
  const [failedImage, setFailedImage] = useState<string>();
  const image = onNow?.programme.image;
  const hasArtwork = Boolean(image) && image !== failedImage;

  return (
    <span
      className={cn(
        "relative block aspect-video overflow-hidden rounded-xl bg-[linear-gradient(150deg,#2b1b1f,#150e10)] ring-1 ring-inset ring-white/[0.07]",
        className,
      )}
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
          <span className="absolute inset-0 bg-[linear-gradient(180deg,rgba(0,0,0,.28)_0%,transparent_32%,transparent_48%,rgba(8,4,5,.88)_100%)]" />
          <span className="absolute bottom-3 left-3 flex h-6 max-w-[80%] sm:max-w-[46%] items-center drop-shadow-[0_1px_4px_rgba(0,0,0,.8)]">
            {logo.src ? (
              <ChannelLogo channel={channel} logo={logo} className="max-h-5 max-w-[80px] sm:max-h-6 sm:max-w-full" />
            ) : (
              <span className="truncate text-[14px] font-bold text-white">{channel.label}</span>
            )}
          </span>
        </>
      ) : (
        <>
          {logo.src ? (
            // The logo's own colours, blurred, light the tile behind it.
            <img
              src={logo.src}
              alt=""
              aria-hidden="true"
              loading="lazy"
              referrerPolicy="no-referrer"
              className="absolute inset-0 h-full w-full scale-150 object-contain opacity-30 blur-2xl saturate-150"
            />
          ) : null}
          <span className="absolute inset-0 flex items-center justify-center px-8">
            <ChannelLogo channel={channel} logo={logo} className="max-h-[52px] max-w-[150px]" />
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
        // With no schedule there is no progress bar to say it, so the badge does.
        <span className="absolute left-3 top-3 flex">
          <LiveBadge />
        </span>
      )}
    </span>
  );
}
