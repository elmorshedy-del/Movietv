import { useEffect, useRef, useState } from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { Link } from "react-router-dom";
import type { TvHomeRow } from "@shared/tv";
import { cn } from "@/lib/utils";
import CategoryCard from "./CategoryCard";
import ChannelCard from "./ChannelCard";

export default function HomeRow({ row }: { row: TvHomeRow }) {
  const shelf = useRef<HTMLDivElement>(null);
  const [canGo, setCanGo] = useState({ back: false, forward: false });

  useEffect(() => {
    const element = shelf.current;
    if (!element) return;
    const measure = () => {
      const { scrollLeft, clientWidth, scrollWidth } = element;
      setCanGo({ back: scrollLeft > 4, forward: scrollLeft + clientWidth < scrollWidth - 4 });
    };
    measure();
    element.addEventListener("scroll", measure, { passive: true });
    const observer = new ResizeObserver(measure);
    observer.observe(element);
    return () => {
      element.removeEventListener("scroll", measure);
      observer.disconnect();
    };
  }, [row.items.length]);

  const scroll = (direction: 1 | -1) =>
    shelf.current?.scrollBy({ left: direction * shelf.current.clientWidth * 0.8, behavior: "smooth" });

  if (!row.items.length) return null;

  return (
    <section data-tv-home-row={row.id} className="mx-auto w-full max-w-[1223px] pt-10">
      <div className="mb-3.5 flex min-h-9 items-center justify-between gap-4 px-5 sm:px-7">
        <h2 className="text-[20px] font-semibold tracking-[-0.02em] text-white sm:text-[22px]">{row.title}</h2>
        <div className="flex shrink-0 items-center gap-1.5">
          {row.kind === "channels" && row.to ? (
            <Link to={row.to} className="px-2 py-2 text-sm font-medium text-[#f0a0aa] hover:text-white">
              See all
            </Link>
          ) : null}
          {/* Fingers swipe; only a mouse needs arrows. */}
          {canGo.back || canGo.forward ? (
            <div className="hidden gap-1.5 [@media(hover:hover)]:flex">
              <ArrowButton label={`Scroll ${row.title} back`} disabled={!canGo.back} onClick={() => scroll(-1)}>
                <ChevronLeft />
              </ArrowButton>
              <ArrowButton label={`Scroll ${row.title} forward`} disabled={!canGo.forward} onClick={() => scroll(1)}>
                <ChevronRight />
              </ArrowButton>
            </div>
          ) : null}
        </div>
      </div>

      <div ref={shelf} className={cn(
          "scrollbar-none flex gap-4 overflow-x-auto px-5 py-1 sm:px-7",
          row.kind === "categories" && "sm:grid sm:grid-cols-2 lg:grid-cols-3",
        )}
      >
        {row.kind === "channels"
          ? row.items.map((channel) => <ChannelCard key={channel.id} channel={channel} />)
          : row.items.map((item) => <CategoryCard key={item.id} item={item} />)}
      </div>
    </section>
  );
}

function ArrowButton({
  label,
  disabled,
  onClick,
  children,
}: {
  label: string;
  disabled: boolean;
  onClick: () => void;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      aria-label={label}
      disabled={disabled}
      onClick={onClick}
      className="grid h-9 w-9 place-items-center rounded-full border border-white/12 text-white/80 transition-colors hover:bg-white/10 disabled:opacity-30 [&_svg]:h-4.5 [&_svg]:w-4.5"
    >
      {children}
    </button>
  );
}
