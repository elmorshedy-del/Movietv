import { useEffect, useRef, useState } from "react";
import { CalendarClock, LayoutGrid } from "lucide-react";
import { Link, useParams } from "react-router-dom";
import { TV_SECTIONS } from "@shared/tv";
import ChannelGrid, { ChannelGridLoading } from "@/components/tv/ChannelGrid";
import ChannelsDown from "@/components/tv/ChannelsDown";
import { useGuide } from "@/components/tv/GuideProvider";
import PageHeading from "@/components/tv/PageHeading";
import Timeline from "@/components/tv/Timeline";
import { useSection, useTimeline } from "@/lib/tv-api";
import { getFavoriteChannelIds, useChannelIds } from "@/lib/tv-preferences";
import { cn } from "@/lib/utils";

export default function Now() {
  // Kept in the address, so Back from a channel returns to the same choice.
  const { sectionId } = useParams();
  const section = TV_SECTIONS.find(({ id }) => id === sectionId)?.id;
  const currentChoice = useRef<HTMLAnchorElement>(null);
  useEffect(() => {
    // On a phone the choices run off the side.
    currentChoice.current?.scrollIntoView({ block: "nearest", inline: "center" });
  }, [section]);
  const [view, setView] = useState<"tiles" | "timeline">("tiles");
  const all = useSection("all");
  const timeline = useTimeline(view === "timeline");
  const guide = useGuide();
  // The channels matter more than their schedules: don't hold the page for long.
  const [waitedEnough, setWaitedEnough] = useState(false);
  useEffect(() => {
    const timer = setTimeout(() => setWaitedEnough(true), 8_000);
    return () => clearTimeout(timer);
  }, []);
  const favoriteIds = useChannelIds(getFavoriteChannelIds);

  const channels = (all.data?.channels ?? [])
    .filter((channel) => !section || channel.section === section)
    .sort((a, b) => Number(favoriteIds.includes(b.id)) - Number(favoriteIds.includes(a.id)));
  const listed = channels.filter((channel) => guide.onNow(channel.id));
  const unlisted = channels.filter((channel) => !guide.onNow(channel.id));
  const isLoading = all.isPending || (guide.isLoading && !waitedEnough && !listed.length);

  return (
    <div className="mx-auto w-full max-w-[1223px] px-5 pb-16 sm:px-7">
      <div className="flex items-center justify-between gap-4">
        <PageHeading>What's on now</PageHeading>
        <div role="group" aria-label="How to show it" className="mt-3 flex shrink-0 rounded-full bg-white/[0.07] p-1">
          <ViewButton active={view === "tiles"} onClick={() => setView("tiles")}>
            <LayoutGrid aria-hidden="true" /> Now
          </ViewButton>
          <ViewButton active={view === "timeline"} onClick={() => setView("timeline")}>
            <CalendarClock aria-hidden="true" /> Guide
          </ViewButton>
        </div>
      </div>

      {all.isError ? (
        <ChannelsDown onRetry={() => void all.refetch()} />
      ) : (
        <>
          <nav aria-label="Type of channel" className="scrollbar-none -mx-5 flex gap-2 overflow-x-auto px-5 pb-5 sm:mx-0 sm:px-0">
            {[{ id: undefined, title: "All" }, ...TV_SECTIONS].map(({ id, title }) => (
              <Link
                key={title}
                ref={id === section ? currentChoice : undefined}
                to={id ? `/now/${id}` : "/now"}
                replace
                aria-current={id === section ? "page" : undefined}
                className={cn(
                  "flex h-10 shrink-0 items-center rounded-full border px-4 text-sm font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[#f47f8c]",
                  id === section
                    ? "border-transparent bg-[#e8707f] text-[#1c0a0d]"
                    : "border-white/12 text-white/80 hover:bg-white/[0.08]",
                )}
              >
                {title}
              </Link>
            ))}
          </nav>

          {isLoading ? (
            <ChannelGridLoading />
          ) : (
            <>
              {view === "tiles" ? (
                <ChannelGrid channels={listed} />
              ) : timeline.data ? (
                <Timeline
                  at={guide.at}
                  rows={listed.map((channel) => ({ channel, programmes: timeline.data.channels[channel.id] ?? [] }))}
                />
              ) : timeline.isError ? (
                <ChannelsDown onRetry={() => void timeline.refetch()} />
              ) : (
                <div aria-busy="true" className="h-[60vh] animate-pulse rounded-2xl bg-white/[0.04]" />
              )}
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

function ViewButton({
  active,
  onClick,
  children,
}: {
  active: boolean;
  onClick: () => void;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      aria-pressed={active}
      onClick={onClick}
      className={cn(
        "flex h-9 items-center gap-2 whitespace-nowrap rounded-full px-3.5 text-sm font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#f47f8c] [&_svg]:hidden [&_svg]:h-4 [&_svg]:w-4 sm:[&_svg]:block",
        active ? "bg-white/90 text-[#1c0a0d]" : "text-white/75 hover:text-white",
      )}
    >
      {children}
    </button>
  );
}
