import { Link } from "react-router-dom";
import type { TvChannelSummary } from "@shared/tv";
import { formatRange } from "@/lib/guide";
import { cn } from "@/lib/utils";
import { useGuide } from "./GuideProvider";
import LiveTile from "./LiveTile";

export default function ChannelCard({
  channel,
  className,
}: {
  channel: TvChannelSummary;
  className?: string;
}) {
  const onNow = useGuide().onNow(channel.id);

  return (
    <Link
      to={`/watch/${encodeURIComponent(channel.id)}`}
      data-tv-channel-card
      className={cn(
        "group block w-[232px] shrink-0 rounded-xl outline-none focus-visible:ring-2 focus-visible:ring-[#f47f8c] focus-visible:ring-offset-4 focus-visible:ring-offset-[#0d090a] sm:w-[272px]",
        className,
      )}
    >
      <LiveTile channel={channel} onNow={onNow} sizes="(min-width: 640px) 290px, 240px" />
      <span className="mt-2.5 block truncate text-[15px] font-semibold leading-5 text-white">
        {onNow?.programme.title ?? channel.label}
      </span>
      {onNow ? (
        <span className="mt-0.5 block truncate text-[13px] leading-5 text-white/60">
          <span className="sm:hidden">
            <span className="font-medium text-white/90">{channel.label}</span> · {onNow.timeLeft}
          </span>
          <span className="hidden sm:inline">
            <span className="font-medium text-white/90">{channel.label}</span> · {formatRange(onNow.programme)}
          </span>
        </span>
      ) : null}
    </Link>
  );
}
