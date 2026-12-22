import { useState } from "react";
import { Link } from "react-router-dom";
import type { TvCategoryCard, TvChannelSummary } from "@shared/tv";
import { brandBackground } from "@/lib/channel-brand";
import type { OnNow } from "@/lib/guide";
import { useSection } from "@/lib/tv-api";
import Artwork from "./Artwork";
import ChannelLogo from "./ChannelLogo";
import { useGuide } from "./GuideProvider";

/** Each mood's own light: the colour its wall of shows fades into. */
const COLORS: Record<string, string> = {
  "movie-night": "#3a0d16",
  arabic: "#0b332e",
  american: "#141f45",
  reality: "#401034",
  food: "#43210a",
  documentaries: "#12321c",
};

interface Showing {
  channel: TvChannelSummary;
  onNow: OnNow | null;
}

/** A mood, pictured by what is on in it this minute. */
export default function CategoryCard({ item }: { item: TvCategoryCard }) {
  const guide = useGuide();
  const section = item.to.split("/").pop()!;
  const showing: Showing[] = (useSection("all").data?.channels ?? [])
    .filter((channel) => channel.sections.includes(section))
    .map((channel) => ({ channel, onNow: guide.onNow(channel.id) }))
    // Pictures first, then shows without one, then channels without a schedule.
    .sort((a, b) => rank(a) - rank(b));
  const titles = [...new Set(showing.flatMap(({ onNow }) => onNow?.programme.title ?? []))].slice(0, 2);
  const color = COLORS[item.id] ?? "#2a1b1e";

  return (
    <Link
      to={item.to}
      data-tv-category-card
      style={{ backgroundColor: color }}
      className="group relative block h-[176px] w-[300px] shrink-0 overflow-hidden rounded-2xl outline-none ring-1 ring-inset ring-white/[0.08] focus-visible:ring-2 focus-visible:ring-[#f47f8c] sm:h-[196px] sm:w-auto"
    >
      <span
        aria-hidden="true"
        className="absolute -right-6 -top-10 grid w-[300px] rotate-[-9deg] grid-cols-2 gap-2 transition-transform duration-700 ease-out motion-safe:group-hover:scale-[1.05]"
      >
        {showing.slice(0, 6).map((entry, index) => (
          // The second column sits lower, so the wall doesn't read as a table.
          <WallTile key={entry.channel.id} {...entry} lowered={index % 2 === 1} />
        ))}
      </span>
      <span
        className="absolute inset-0"
        style={{
          background: `linear-gradient(90deg, ${color} 8%, ${color}b3 34%, transparent 64%), linear-gradient(0deg, ${color} 6%, transparent 62%)`,
        }}
      />
      <span className="absolute inset-x-0 bottom-0 p-4 sm:p-5">
        <span className="block max-w-[210px] text-balance font-display text-[23px] leading-[1.15] text-white sm:text-[26px]">
          {item.title}
        </span>
        {titles.length ? (
          <span className="mt-1.5 block truncate text-[13px] leading-5 text-white/75">{titles.join(" · ")}</span>
        ) : null}
      </span>
    </Link>
  );
}

const rank = ({ onNow }: Showing) => (onNow?.programme.image ? 0 : onNow ? 1 : 2);

function WallTile({ channel, onNow, lowered }: Showing & { lowered: boolean }) {
  const [failedImage, setFailedImage] = useState<string>();
  const image = onNow?.programme.image;
  return (
    <span
      className={`relative grid aspect-video place-items-center overflow-hidden rounded-lg ${lowered ? "translate-y-7" : ""}`}
      style={{ background: brandBackground(channel.id) }}
    >
      {image && image !== failedImage ? (
        <Artwork
          key={image}
          image={image}
          sizes="150px"
          onFail={() => setFailedImage(image)}
          className="absolute inset-0 h-full w-full"
        />
      ) : (
        <ChannelLogo channel={channel} small className="text-[13px]" />
      )}
    </span>
  );
}
