import { useEffect, useState } from "react";
import { Heart } from "lucide-react";
import { Link } from "react-router-dom";
import type { TvChannelSummary } from "@shared/tv";
import ChannelGrid from "@/components/tv/ChannelGrid";
import ChannelLogo, { useChannelLogo } from "@/components/tv/ChannelLogo";
import ChannelsDown from "@/components/tv/ChannelsDown";
import { useGuide } from "@/components/tv/GuideProvider";
import PageHeading from "@/components/tv/PageHeading";
import ProgressBar from "@/components/tv/ProgressBar";
import { formatClock, type OnNow } from "@/lib/guide";
import { SECTIONS } from "@/lib/sections";
import { useSection } from "@/lib/tv-api";
import { getFavoriteChannelIds, useChannelIds } from "@/lib/tv-preferences";
import { cn } from "@/lib/utils";

export default function Now() {
  const [type, setType] = useState("all");
  const all = useSection("all");
  const guide = useGuide();
  // The channels matter more than their schedules: don't hold the page for long.
  const [waitedEnough, setWaitedEnough] = useState(false);
  useEffect(() => {
    const timer = setTimeout(() => setWaitedEnough(true), 8_000);
    return () => clearTimeout(timer);
  }, []);
  const favoriteIds = useChannelIds(getFavoriteChannelIds);

  const channels = (all.data?.channels ?? [])
    .filter((channel) => type === "all" || channel.sections.includes(type))
    .sort((a, b) => Number(favoriteIds.includes(b.id)) - Number(favoriteIds.includes(a.id)));
  const listed = channels.flatMap((channel) => {
    const onNow = guide.onNow(channel.id);
    return onNow ? [{ channel, onNow }] : [];
  });
  const unlisted = channels.filter((channel) => !guide.onNow(channel.id));
  const isLoading = all.isPending || (guide.isLoading && !waitedEnough && !listed.length);

  return (
    <div className="mx-auto w-full max-w-[1223px] px-5 pb-16 sm:px-7">
      <PageHeading>What's on now</PageHeading>

      {all.isError ? (
        <ChannelsDown onRetry={() => void all.refetch()} />
      ) : (
        <>
          <div role="group" aria-label="Type of channel" className="scrollbar-none -mx-5 flex gap-2 overflow-x-auto px-5 pb-5 sm:mx-0 sm:px-0">
            {[{ id: "all", label: "All" }, ...SECTIONS].map(({ id, label }) => (
              <button
                key={id}
                type="button"
                aria-pressed={type === id}
                onClick={() => setType(id)}
                className={cn(
                  "h-10 shrink-0 rounded-full border px-4 text-sm font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#f47f8c]",
                  type === id
                    ? "border-transparent bg-[#e8707f] text-[#1c0a0d]"
                    : "border-white/12 text-white/80 hover:bg-white/[0.08]",
                )}
              >
                {label}
              </button>
            ))}
          </div>

          {isLoading ? (
            <div aria-busy="true" aria-label="Loading what's on" className="grid gap-2.5 lg:grid-cols-2">
              {Array.from({ length: 8 }).map((_, index) => (
                <div key={index} className="h-[92px] animate-pulse rounded-2xl bg-white/[0.04]" />
              ))}
            </div>
          ) : (
            <>
              <ul className="grid grid-cols-1 gap-2.5 lg:grid-cols-2">
                {listed.map(({ channel, onNow }) => (
                  <li key={channel.id}>
                    <NowRow channel={channel} onNow={onNow} isFavorite={favoriteIds.includes(channel.id)} />
                  </li>
                ))}
              </ul>
              {unlisted.length ? (
                <section className={listed.length ? "pt-10" : undefined}>
                  <h2 className="text-[20px] font-semibold text-white">
                    {listed.length ? "Also on" : "On right now"}
                  </h2>
                  <p className="mb-4 mt-1 text-[15px] leading-6 text-white/60">
                    These channels don't share what they're playing. Open one to see.
                  </p>
                  <ChannelGrid channels={unlisted} />
                </section>
              ) : null}
            </>
          )}
        </>
      )}
    </div>
  );
}

function NowRow({
  channel,
  onNow,
  isFavorite,
}: {
  channel: TvChannelSummary;
  onNow: OnNow;
  isFavorite: boolean;
}) {
  const logo = useChannelLogo(channel);
  const { programme, next, progress, timeLeft } = onNow;

  return (
    <Link
      to={`/watch/${encodeURIComponent(channel.id)}`}
      data-tv-now-row
      className="flex min-h-[92px] items-center gap-4 rounded-2xl border border-white/[0.07] bg-[#171012] p-3 pr-4 outline-none transition-colors hover:border-[#ef7f8d]/45 focus-visible:ring-2 focus-visible:ring-[#f47f8c]"
    >
      <span className="flex h-[66px] w-[92px] shrink-0 items-center justify-center overflow-hidden rounded-xl bg-[#241719] px-2 sm:w-[112px]">
        <ChannelLogo channel={channel} logo={logo} className="max-h-[36px] max-w-full" compact />
      </span>
      <span className="min-w-0 flex-1">
        <span className="flex items-center gap-1.5 text-[13px] text-[#f0a0aa]">
          <span className="truncate">{channel.label}</span>
          {isFavorite ? <Heart className="h-3 w-3 shrink-0 fill-current" aria-label="In your favorites" /> : null}
          <span className="ml-auto shrink-0 pl-3 text-white/55">{timeLeft}</span>
        </span>
        <span className="mt-0.5 block truncate text-[16px] font-semibold leading-6 text-white">{programme.title}</span>
        <ProgressBar value={progress} className="mt-1.5" />
        {next ? (
          <span className="mt-1.5 block truncate text-[13px] text-white/55">
            {formatClock(next.startsAt)} {next.title}
          </span>
        ) : null}
      </span>
    </Link>
  );
}
