import { useState } from "react";
import type { TvChannelSummary } from "@shared/tv";
import { channelBrand, TYPE_STYLES } from "@/lib/channel-brand";
import { cn } from "@/lib/utils";

/**
 * A channel's name as a mark: its logo, or its name set in type. The box is
 * sized in em, so the text size of `className` sets the size of either.
 */
export default function ChannelLogo({
  channel,
  className,
  small = false,
}: {
  channel: TvChannelSummary;
  className?: string;
  /** Where there is no room for a long Arabic name and its translation. */
  small?: boolean;
}) {
  const [failed, setFailed] = useState<string[]>([]);
  const { logo, type = { main: channel.label } } = channelBrand(channel.id);
  const shorten = small && type.style === "arabic";
  const sources = logo ? [channel.brandIcon, ...(channel.logoSources ?? []), channel.icon] : [];
  const src = sources.find((source): source is string => Boolean(source) && !failed.includes(source!));

  if (src) {
    // Only the logo we picked is known to survive being turned white.
    const white = logo === "white" && src === channel.brandIcon;
    return (
      <img
        src={src}
        alt=""
        loading="lazy"
        decoding="async"
        referrerPolicy="no-referrer"
        onError={() => setFailed((list) => [...list, src])}
        className={cn("block max-h-[2.7em] max-w-[7.2em] object-contain", white && "brightness-0 invert", className)}
      />
    );
  }

  return (
    <span className={cn("flex max-w-full flex-col items-center whitespace-nowrap text-center text-white", className)}>
      <span className={cn("max-w-full truncate leading-none", TYPE_STYLES[type.style ?? "bold"], shorten && "text-[1.25em]")}>{type.main}</span>
      {type.sub && !shorten ? (
        <span className="mt-[0.3em] text-[max(0.52em,10px)] font-semibold uppercase leading-none tracking-[0.14em] text-white/80">
          {type.sub}
        </span>
      ) : null}
    </span>
  );
}
