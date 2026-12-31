import { useEffect, useRef, useState, type ReactNode } from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { Link } from "react-router-dom";
import { cn } from "@/lib/utils";

interface ShelfProps {
  title: string;
  /** Where the title leads, when there is more to see. */
  to?: string;
  /** How many things are on it, to notice when that changes. */
  count: number;
  className?: string;
  children: ReactNode;
}

/** A titled row that scrolls sideways: channels on the home page, movies in the room. */
export default function Shelf({ title, to, count, className, children }: ShelfProps) {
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
  }, [count]);

  const scroll = (direction: 1 | -1) =>
    shelf.current?.scrollBy({ left: direction * shelf.current.clientWidth * 0.8, behavior: "smooth" });

  return (
    <section aria-label={title} className={cn("min-w-0", className)}>
      <div className="mb-3.5 flex min-h-9 items-center justify-between gap-4 px-5 sm:px-7">
        <h2 className="font-display text-[24px] leading-tight text-[#f8f1ec] sm:text-[28px]">{title}</h2>
        {/* A row that fits has nothing more to see. */}
        {canGo.back || canGo.forward ? (
          <div className="flex shrink-0 items-center gap-1.5">
            {to ? (
              <Link to={to} className="px-2 py-2 text-sm font-medium text-[#f0a0aa] hover:text-white">
                See all
              </Link>
            ) : null}
            {/* Fingers swipe; only a mouse needs arrows. */}
            <div className="hidden gap-1.5 [@media(hover:hover)]:flex">
              <ArrowButton label={`Scroll ${title} back`} disabled={!canGo.back} onClick={() => scroll(-1)}>
                <ChevronLeft />
              </ArrowButton>
              <ArrowButton label={`Scroll ${title} forward`} disabled={!canGo.forward} onClick={() => scroll(1)}>
                <ChevronRight />
              </ArrowButton>
            </div>
          </div>
        ) : null}
      </div>

      <div ref={shelf} className="scrollbar-none flex gap-4 overflow-x-auto px-5 py-1 sm:px-7">
        {children}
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
  children: ReactNode;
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
