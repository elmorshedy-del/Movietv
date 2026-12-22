import type { TvChannelSummary } from "@shared/tv";
import ChannelCard from "./ChannelCard";

const GRID = "grid grid-cols-2 gap-x-3 gap-y-6 sm:gap-x-4 md:grid-cols-3 lg:grid-cols-4";

export default function ChannelGrid({ channels }: { channels: TvChannelSummary[] }) {
  return (
    <div className={GRID}>
      {channels.map((channel) => (
        <ChannelCard key={channel.id} channel={channel} className="w-full sm:w-full" />
      ))}
    </div>
  );
}

export function ChannelGridLoading() {
  return (
    <div className={GRID} aria-busy="true" aria-label="Loading channels">
      {Array.from({ length: 10 }).map((_, index) => (
        <div key={index} className="aspect-video animate-pulse rounded-xl bg-white/[0.04]" />
      ))}
    </div>
  );
}
