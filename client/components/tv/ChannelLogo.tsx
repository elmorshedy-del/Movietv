import { useState } from "react";
import type { TvChannelSummary } from "@shared/tv";
import { cn } from "@/lib/utils";
import ChannelWordmark from "./ChannelWordmark";

/** Artwork drawn in dark ink, unreadable on our dark cards without a light backing. */
const DARK_LOGOS = new Set(["mbc-max"]);

/** The first logo that loads, or null once there is none and the name has to stand in. */
export function useChannelLogo(channel: TvChannelSummary) {
  const [failed, setFailed] = useState<string[]>([]);
  const sources = [...(channel.logoSources ?? []), channel.brandIcon, channel.icon];
  const src = sources.find((source): source is string => Boolean(source) && !failed.includes(source!)) ?? null;
  return { src, onError: () => src && setFailed((list) => [...list, src]) };
}

export default function ChannelLogo({
  channel,
  logo,
  className,
  compact = false,
}: {
  channel: TvChannelSummary;
  logo: ReturnType<typeof useChannelLogo>;
  className?: string;
  /** For small boxes that already have the name beside them. */
  compact?: boolean;
}) {
  if (!logo.src) {
    return (
      <span className={cn("block", compact && "scale-75")}>
        <ChannelWordmark channel={channel} />
      </span>
    );
  }
  return (
    <img
      src={logo.src}
      alt=""
      loading="lazy"
      decoding="async"
      referrerPolicy="no-referrer"
      onError={logo.onError}
      className={cn(
        "object-contain",
        DARK_LOGOS.has(channel.id) && "rounded-lg bg-[#f3e6e0] px-2.5 py-1",
        className,
      )}
    />
  );
}
