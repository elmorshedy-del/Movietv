import { useState } from "react";
import { Link } from "react-router-dom";
import type { TvHomeRow } from "@shared/tv";
import Artwork from "@/components/tv/Artwork";
import ChannelLogo from "@/components/tv/ChannelLogo";
import { useGuide } from "@/components/tv/GuideProvider";
import { brandBackground } from "@/lib/channel-brand";
import { formatShortClock } from "@/lib/guide";
import { startingSoon, type Upcoming } from "@/lib/home";

export default function StartingSoon({ rows }: { rows: TvHomeRow[] }) {
  const { onNow, at } = useGuide();
  const soon = startingSoon(rows, onNow, at);
  if (!soon.length) return null;
  return (
    <section
      data-tv-soon
      className="mx-auto w-full max-w-[1280px] px-5 pt-14 sm:px-7 lg:grid lg:grid-cols-[minmax(0,4fr)_minmax(0,8fr)] lg:gap-10 lg:pt-24"
    >
      <h2 className="font-display text-[29px] leading-none text-[#f8f1ec] lg:text-[46px]">Starting soon</h2>
      <ol className="mt-5 lg:mt-0">
        {soon.map((each, i) => (
          <li key={each.channel.id} className="border-t border-white/[0.09] last:border-b">
            <Row {...each} repeatsTime={soon[i - 1]?.programme.startsAt === each.programme.startsAt} />
          </li>
        ))}
      </ol>
    </section>
  );
}

function Row({ channel, programme, repeatsTime }: Upcoming & { repeatsTime: boolean }) {
  const [failedImage, setFailedImage] = useState<string>();
  const { image } = programme;
  return (
    <Link
      to={`/watch/${encodeURIComponent(channel.id)}`}
      className="group flex items-center gap-4 rounded-md py-4 outline-none focus-visible:ring-2 focus-visible:ring-[#f47f8c] lg:gap-8 lg:py-5"
    >
      <span className="w-[62px] shrink-0 font-display text-[22px] lining-nums text-[#f8a8ae] lg:w-[104px] lg:text-[34px]">
        <span className={repeatsTime ? "sr-only" : undefined}>{formatShortClock(programme.startsAt)}</span>
      </span>
      <span className="min-w-0 flex-1">
        <span className="line-clamp-2 text-[16px] font-medium leading-[1.3] text-[#f8f1ec] transition-colors group-hover:text-white lg:text-[20px]">
          {programme.title}
        </span>
        <span className="mt-0.5 block truncate text-[13.5px] text-white/55 lg:text-[15px]">{channel.label}</span>
      </span>
      <span
        aria-hidden="true"
        className="relative grid aspect-video w-[92px] shrink-0 place-items-center overflow-hidden rounded-lg lg:w-[136px]"
        style={{ background: brandBackground(channel.id) }}
      >
        {image && image !== failedImage ? (
          <Artwork image={image} sizes="136px" onFail={() => setFailedImage(image)} className="absolute inset-0 h-full w-full" />
        ) : (
          <ChannelLogo channel={channel} small className="text-[8px] lg:text-[11px]" />
        )}
      </span>
    </Link>
  );
}
