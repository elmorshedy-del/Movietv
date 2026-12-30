import { useEffect, useRef } from "react";
import * as Tabs from "@radix-ui/react-tabs";
import { ArrowRight } from "lucide-react";
import { Link, useSearchParams } from "react-router-dom";
import type { TvChannelSummary, TvHomeRow } from "@shared/tv";
import { useGuide } from "@/components/tv/GuideProvider";
import LiveTile from "@/components/tv/LiveTile";
import { leadWithPicture } from "@/lib/home";
import { cn } from "@/lib/utils";

const FOCUS = "outline-none focus-visible:ring-2 focus-visible:ring-[#f47f8c]";

interface KindsProps {
  rows: TvHomeRow[];
  /** Channels already on the big screen above. */
  onScreen: string[];
}

/** The kinds of channel as big words, and a few channels of the chosen one. */
export default function Kinds({ rows, onScreen }: KindsProps) {
  // Kept in the address, so Back from a channel returns to the same kind.
  const [params, setParams] = useSearchParams();
  const row = rows.find(({ id }) => id === params.get("kind")) ?? rows[0];
  const { onNow, at } = useGuide();
  const list = useRef<HTMLDivElement>(null);

  const chosen = row?.id;
  useEffect(() => {
    const word = list.current?.querySelector<HTMLElement>("[aria-selected=true]");
    if (!list.current || !word) return;
    list.current.scrollTo({ left: word.offsetLeft - (list.current.clientWidth - word.clientWidth) / 2 });
  }, [chosen]);

  if (!row) return null;
  const items = leadWithPicture(
    row.items.filter(({ id }) => !onScreen.includes(id)),
    onNow,
    at,
  );

  return (
    <Tabs.Root value={row.id} onValueChange={(kind) => setParams({ kind }, { replace: true })} asChild>
      <section data-tv-kinds className="pt-9 lg:pt-14">
        <Tabs.List
          ref={list}
          aria-label="Kinds of channel"
          className="scrollbar-none fade-right relative mx-auto flex max-w-[1280px] items-baseline gap-6 overflow-x-auto px-5 sm:px-7 lg:gap-8"
        >
          {rows.map(({ id, title }) => (
            <Tabs.Trigger
              key={id}
              value={id}
              className={cn(
                "group relative shrink-0 rounded-md pb-3 pt-2 font-display text-[29px] leading-none tracking-[-0.01em] text-white/40 transition-colors duration-300 hover:text-white/70 data-[state=active]:text-[#f8f1ec] lg:text-[34px]",
                FOCUS,
              )}
            >
              {title}
              <span className="rose-gradient absolute bottom-0 left-0 h-[3px] w-8 rounded-full opacity-0 transition-opacity duration-300 group-data-[state=active]:opacity-100" />
            </Tabs.Trigger>
          ))}
        </Tabs.List>

        <Tabs.Content
          key={row.id}
          value={row.id}
          data-tv-home-row={row.id}
          className="mx-auto w-full max-w-[1280px] px-5 outline-none motion-safe:animate-in motion-safe:fade-in motion-safe:duration-500 sm:px-7"
        >
          <div className="mt-6 grid grid-cols-2 gap-x-3.5 gap-y-6 lg:mt-9 lg:grid-cols-4 lg:gap-x-5 lg:gap-y-8">
            {items.slice(0, 5).map((channel, i) => (
              <Show key={channel.id} channel={channel} large={i === 0} />
            ))}
          </div>
          {row.to ? (
            <Link
              to={row.to}
              className={cn("mt-5 inline-flex h-11 items-center gap-2 rounded-md text-[15px] font-medium text-[#f4a6ae] hover:text-white", FOCUS)}
            >
              See all <span className="sr-only">{row.title}</span>
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </Link>
          ) : null}
        </Tabs.Content>
      </section>
    </Tabs.Root>
  );
}

function Show({ channel, large }: { channel: TvChannelSummary; large: boolean }) {
  const onNow = useGuide().onNow(channel.id);
  return (
    <Link
      to={`/watch/${encodeURIComponent(channel.id)}`}
      data-tv-channel-card
      className={cn("group block min-w-0 rounded-xl focus-visible:ring-offset-4 focus-visible:ring-offset-[#0d090a]", FOCUS, large && "col-span-2 lg:row-span-2")}
    >
      <LiveTile
        channel={channel}
        onNow={onNow}
        sizes={large ? "(min-width: 1024px) 610px, 100vw" : "(min-width: 1024px) 300px, 50vw"}
        className={cn("rounded-[14px]", large && "lg:rounded-[18px]")}
      />
      <span
        className={cn(
          "block truncate text-[#f8f1ec]",
          large ? "mt-3.5 font-display text-[22px] leading-[1.35] lg:mt-4 lg:text-[26px]" : "mt-2.5 text-[15px] font-medium lg:mt-3 lg:text-[16px]",
        )}
      >
        {onNow?.programme.title ?? channel.label}
      </span>
      {onNow ? (
        <span className="mt-0.5 block truncate text-[13px] text-white/55 lg:text-[13.5px]">
          {channel.label}
          {/* Two in a row on a phone leave no room for it. */}
          <span className={large ? undefined : "hidden sm:inline"}> · {onNow.timeLeft}</span>
        </span>
      ) : null}
    </Link>
  );
}
