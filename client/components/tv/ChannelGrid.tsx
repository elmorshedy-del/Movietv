import type { TvChannelSummary } from "@shared/tv";
import ChannelCard from "./ChannelCard";

const GRID = "grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5";

export default function ChannelGrid({ channels }: { channels: TvChannelSummary[] }) {
  return (
    <div className={GRID}>
      {channels.map((channel) => (
        <ChannelCard key={channel.id} channel={channel} className="w-full" />
      ))}
    </div>
  );
}

export function ChannelGridLoading() {
  return (
    <div className={GRID} aria-busy="true" aria-label="Loading channels">
      {Array.from({ length: 10 }).map((_, index) => (
        <div key={index} className="h-[152px] animate-pulse rounded-2xl bg-white/[0.04]" />
      ))}
    </div>
  );
}
