import { Clapperboard, Globe2, Mic2, MoonStar, Shirt, UtensilsCrossed, type LucideIcon } from "lucide-react";
import { Link } from "react-router-dom";
import type { TvCategoryCard } from "@shared/tv";

const ICONS: Record<TvCategoryCard["icon"], LucideIcon> = {
  movie: Clapperboard,
  talk: Mic2,
  fashion: Shirt,
  food: UtensilsCrossed,
  discover: Globe2,
  arabic: MoonStar,
};

const PHOTOS: Record<TvCategoryCard["icon"], string> = {
  movie: "photo-1489599849927-2ee91cede3ba",
  talk: "photo-1478737270239-2f02b77fc618",
  fashion: "photo-1496747611176-843222e1e57c",
  food: "photo-1504674900247-0877df9cc836",
  discover: "photo-1469474968028-56623f02e42e",
  arabic: "photo-1572252009286-268acec5ca0a",
};

export default function CategoryCard({ item }: { item: TvCategoryCard }) {
  const Icon = ICONS[item.icon];

  return (
    <Link
      to={item.to}
      data-tv-category-card
      className="group relative flex aspect-video w-[232px] shrink-0 items-end overflow-hidden rounded-xl sm:w-[272px] border border-white/[0.07] bg-[#2a1b1e] p-3.5 outline-none transition-colors duration-200 hover:border-[#ef7f8d]/45 focus-visible:ring-2 focus-visible:ring-[#f47f8c]"
    >
      {/* Seen only while the photo loads, or if it can't. */}
      <Icon className="absolute left-1/2 top-9 h-10 w-10 -translate-x-1/2 text-white/20" strokeWidth={1.3} aria-hidden="true" />
      <img
        src={`https://images.unsplash.com/${PHOTOS[item.icon]}?auto=format&fit=crop&w=640&q=80`}
        alt=""
        loading="lazy"
        className="absolute inset-0 h-full w-full object-cover brightness-90 transition-transform duration-500 motion-safe:group-hover:scale-105"
        onError={(event) => {
          event.currentTarget.style.display = "none";
        }}
      />
      <span className="absolute inset-0 bg-[linear-gradient(180deg,transparent_30%,rgba(12,8,9,.9)_100%)]" />
      <span className="relative text-[18px] font-semibold leading-6 text-white">{item.title}</span>
    </Link>
  );
}
