import { Link } from "react-router-dom";
import type { TvChannelSummary } from "@shared/tv";
import { cn } from "@/lib/utils";
import ChannelLogo, { useChannelLogo } from "./ChannelLogo";
import { useGuide } from "./GuideProvider";
import ProgressBar from "./ProgressBar";

export default function ChannelCard({
  channel,
  className,
}: {
  channel: TvChannelSummary;
  className?: string;
}) {
  const logo = useChannelLogo(channel);
  const onNow = useGuide().onNow(channel.id);
  const quality = channel.quality === "unknown" ? null : channel.quality.toUpperCase();

  return (
    <Link
      to={`/watch/${encodeURIComponent(channel.id)}`}
      data-tv-channel-card
      aria-label={onNow ? `${channel.label}: ${onNow.programme.title}` : channel.label}
      className={cn(
        "group relative flex h-[152px] w-[204px] shrink-0 flex-col overflow-hidden rounded-2xl border border-white/[0.07] bg-[linear-gradient(160deg,#241719_0%,#171012_60%,#120c0d_100%)] outline-none transition-colors duration-200 hover:border-[#ef7f8d]/45 focus-visible:ring-2 focus-visible:ring-[#f47f8c]",
        className,
      )}
    >
      {quality ? (
        <span className="absolute right-3 top-2.5 text-[11px] font-semibold text-white/50">{quality}</span>
      ) : null}
      <span className="flex min-h-0 flex-1 items-center justify-center px-6 pt-3">
        <ChannelLogo
          channel={channel}
          logo={logo}
          className="max-h-[46px] max-w-[132px] transition-transform duration-200 motion-safe:group-hover:scale-105"
        />
      </span>
      <span className="block px-3.5 pb-3.5">
        {/* A drawn name is already the logo, so it isn't written twice. */}
        {logo.src ? (
          <span className="block truncate text-[14px] font-semibold leading-5 text-white">{channel.label}</span>
        ) : null}
        {onNow ? (
          <>
            <span className="block truncate text-[13px] leading-5 text-white/65">{onNow.programme.title}</span>
            <ProgressBar value={onNow.progress} className="mt-1.5" />
          </>
        ) : null}
      </span>
    </Link>
  );
}
