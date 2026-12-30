import { useId } from "react";
import { Link } from "react-router-dom";
import { cn } from "@/lib/utils";

const BUTTON =
  "relative isolate inline-flex h-12 items-center gap-2 overflow-hidden rounded-full px-4 text-[14px] font-semibold max-[379px]:gap-1.5 max-[379px]:px-3 max-[379px]:text-[13px] transition duration-300 hover:-translate-y-0.5 active:translate-y-0 active:scale-[.97] sm:gap-2.5 sm:px-6 sm:text-[15px] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#f8a8ae] focus-visible:ring-offset-2 focus-visible:ring-offset-[#100b0c]";

/** The two ways into the site from her greeting. */
export default function HeroButtons() {
  return (
    <>
      <Link to="/now" className={cn(BUTTON, "hero-button text-[#1c0a0d]")}>
        <PlayingTv /> What's on now
      </Link>
      <Link to="/favorites" className={cn(BUTTON, "hero-button-outline text-white")}>
        <BeatingHeart /> Your favorites
      </Link>
    </>
  );
}

/** A television with something on: the bars on its screen move. */
function PlayingTv() {
  return (
    <svg
      viewBox="0 0 24 24"
      className="h-[22px] w-[22px]"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="m17 2-5 5-5-5" />
      <rect x="2" y="7" width="20" height="15" rx="2.5" />
      <g className="playing-bars">
        <path d="M8 18.5v-7" />
        <path d="M12 18.5v-7" />
        <path d="M16 18.5v-7" />
      </g>
    </svg>
  );
}

function BeatingHeart() {
  const color = useId();
  return (
    <svg viewBox="0 0 24 24" className="beating-heart h-[21px] w-[21px]" aria-hidden="true">
      <defs>
        <linearGradient id={color} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#ffb79c" />
          <stop offset=".5" stopColor="#f5798b" />
          <stop offset="1" stopColor="#d765a0" />
        </linearGradient>
      </defs>
      <path
        fill={`url(#${color})`}
        d="M12 21.2 3.6 12.9a5.6 5.6 0 0 1 7.9-7.9l.5.5.5-.5a5.6 5.6 0 0 1 7.9 7.9Z"
      />
    </svg>
  );
}
