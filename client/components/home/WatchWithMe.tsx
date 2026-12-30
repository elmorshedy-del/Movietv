import { useId } from "react";
import { ArrowRight } from "lucide-react";
import { Link } from "react-router-dom";
import { Stars } from "./Sky";

const BETWEEN_US = "M96 226C200 40 500 40 604 206";

/** The way into Watch Together: two stars far apart, joined by one line. */
export default function WatchWithMe() {
  const line = useId();
  const star = useId();
  return (
    <section className="mx-auto w-full max-w-[1280px] px-5 pt-14 sm:px-7 lg:pt-24">
      <Link
        to="/watch-together"
        className="with-me group relative block overflow-hidden rounded-[26px] outline-none focus-visible:ring-2 focus-visible:ring-[#f47f8c] focus-visible:ring-offset-4 focus-visible:ring-offset-[#0d090a] lg:rounded-[34px]"
      >
        <Stars count={90} clearMiddle />
        <svg
          viewBox="0 0 700 300"
          className="absolute inset-x-0 top-0 h-[210px] w-full sm:h-[260px] lg:left-auto lg:top-1/2 lg:h-[380px] lg:w-[56%] lg:-translate-y-1/2"
          aria-hidden="true"
        >
          <defs>
            <linearGradient id={line} x1="0" x2="1">
              <stop offset="0" stopColor="#ffb79c" />
              <stop offset=".5" stopColor="#f5798b" />
              <stop offset="1" stopColor="#dd689b" />
            </linearGradient>
            <radialGradient id={star}>
              <stop offset="0" stopColor="#fff" />
              <stop offset=".12" stopColor="#ffe9e2" />
              <stop offset=".3" stopColor="#ff9aa6" stopOpacity=".45" />
              <stop offset="1" stopColor="#ff9aa6" stopOpacity="0" />
            </radialGradient>
          </defs>
          <g fill="none" stroke={`url(#${line})`} strokeLinecap="round">
            <path d={BETWEEN_US} strokeWidth="9" strokeOpacity=".12" />
            <path d={BETWEEN_US} strokeWidth="2" strokeDasharray="1 9" />
          </g>
          <circle cx="96" cy="226" r="40" fill={`url(#${star})`} />
          <circle cx="604" cy="206" r="40" fill={`url(#${star})`} />
          <path
            transform="translate(350 82) scale(1.5)"
            d="M0 9.200-8.400.9A5.600 5.600 0 0 1-.5-7l.5.5.5-.5A5.600 5.600 0 0 1 8.400.9Z"
            fill={`url(#${line})`}
          />
        </svg>
        <div className="relative px-6 pb-8 pt-[214px] sm:pt-[264px] lg:w-[46%] lg:px-14 lg:py-[92px]">
          <h2 className="text-balance font-display text-[34px] leading-[1.1] text-[#f8f1ec] lg:text-[52px]">Watch a movie with me</h2>
          <p className="mt-3 text-[17px] leading-6 text-white/75 lg:mt-5 lg:text-[19px]">You pick.</p>
          <span className="rose-gradient mt-6 grid h-[52px] w-[52px] place-items-center rounded-full text-[#1c0a0d] transition-transform duration-300 motion-safe:group-hover:translate-x-1.5 lg:mt-8">
            <ArrowRight className="h-6 w-6" aria-hidden="true" />
          </span>
        </div>
      </Link>
    </section>
  );
}
