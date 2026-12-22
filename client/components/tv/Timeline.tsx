import { Link } from "react-router-dom";
import type { TvChannelSummary, TvProgramme } from "@shared/tv";
import { formatClock, formatRange } from "@/lib/guide";
import { brandBackground } from "@/lib/channel-brand";
import { cn } from "@/lib/utils";
import ChannelLogo from "./ChannelLogo";

const MINUTE = 60_000;
const HALF_HOUR = 30 * MINUTE;
const HOURS = 6;
const PIXELS_PER_MINUTE = 5;

const pixels = (milliseconds: number) => (milliseconds / MINUTE) * PIXELS_PER_MINUTE;

/** The classic TV guide: channels down the side, the next hours across. */
export default function Timeline({
  rows,
  at,
}: {
  rows: Array<{ channel: TvChannelSummary; programmes: TvProgramme[] }>;
  at: number;
}) {
  const from = Math.floor(at / HALF_HOUR) * HALF_HOUR;
  const until = from + HOURS * 60 * MINUTE;
  const width = pixels(until - from);
  const slots = Array.from({ length: HOURS * 2 }, (_, index) => from + index * HALF_HOUR);

  return (
    <div
      tabIndex={0}
      role="region"
      aria-label="TV guide for the next hours"
      className="relative max-h-[calc(100dvh-210px)] min-h-[380px] overflow-auto rounded-2xl [scrollbar-color:#5a3a41_transparent] [scrollbar-width:thin] border border-white/[0.07] bg-[#120c0d] outline-none [--logos:84px] focus-visible:ring-2 focus-visible:ring-[#f47f8c] sm:[--logos:140px]"
    >
      <div className="relative" style={{ width: `calc(var(--logos) + ${width}px)` }}>
        <div className="sticky top-0 z-30 flex h-11 border-b border-white/[0.07] bg-[#1a1113]">
          <div className="sticky left-0 z-10 w-[var(--logos)] shrink-0 bg-[#1a1113]" />
          {slots.map((slot) => (
            <div
              key={slot}
              style={{ width: pixels(HALF_HOUR) }}
              className="flex shrink-0 items-center border-l border-white/[0.07] pl-3 text-[13px] font-medium text-white/65"
            >
              {formatClock(slot)}
            </div>
          ))}
        </div>
        {rows.map(({ channel, programmes }) => (
          <TimelineRow key={channel.id} channel={channel}>
            {programmes
              .filter((programme) => programme.endsAt > from && programme.startsAt < until)
              .map((programme) => {
                const start = Math.max(programme.startsAt, from);
                const isOn = programme.startsAt <= at && at < programme.endsAt;
                return (
                  <Link
                    key={programme.startsAt}
                    to={`/watch/${encodeURIComponent(channel.id)}`}
                    tabIndex={isOn ? 0 : -1}
                    title={`${programme.title}, ${formatRange(programme)}`}
                    style={{
                      left: pixels(start - from) + 2,
                      width: pixels(Math.min(programme.endsAt, until) - start) - 4,
                    }}
                    className={cn(
                      "absolute inset-y-1 overflow-clip rounded-lg px-3 py-2 outline-none transition-colors focus-visible:ring-2 focus-visible:ring-[#f47f8c]",
                      isOn ? "bg-[#4a2029] [text-shadow:0_0_4px_#4a2029,0_0_4px_#4a2029] hover:bg-[#5a2832]" : "bg-white/[0.045] hover:bg-white/[0.09]",
                    )}
                  >
                    {/* Stays in view while a long programme scrolls past the logos. */}
                    <span className="sticky left-[calc(var(--logos)+14px)] z-[11] block w-fit max-w-full">
                      <span className="block truncate text-[14px] font-semibold leading-5 text-white">
                        {programme.title}
                      </span>
                      <span className="block truncate text-[12px] leading-5 text-white/60">
                        {[formatRange(programme), programme.episode].filter(Boolean).join(" · ")}
                      </span>
                    </span>
                  </Link>
                );
              })}
          </TimelineRow>
        ))}
        <div
          aria-hidden="true"
          style={{ left: `calc(var(--logos) + ${pixels(at - from)}px)` }}
          className="pointer-events-none absolute inset-y-0 top-11 z-10 w-[2px] bg-[#ef5f73]"
        />
      </div>
    </div>
  );
}

function TimelineRow({ channel, children }: { channel: TvChannelSummary; children: React.ReactNode }) {
  return (
    <div data-tv-timeline-row className="flex h-[66px] border-b border-white/[0.05] last:border-b-0">
      <Link
        to={`/watch/${encodeURIComponent(channel.id)}`}
        aria-label={channel.label}
        style={{ background: brandBackground(channel.id) }}
        className="sticky left-0 z-20 flex w-[var(--logos)] shrink-0 items-center justify-center overflow-hidden px-2 outline-none transition-[filter] hover:brightness-125 focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[#f47f8c] sm:px-5"
      >
        <ChannelLogo channel={channel} small className="text-[9.5px] sm:text-[12px]" />
      </Link>
      <div className="relative flex-1">{children}</div>
    </div>
  );
}
