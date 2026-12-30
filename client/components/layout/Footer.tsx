import { Heart, Lock } from "lucide-react";
import { Stars } from "@/components/home/Sky";
import { lockSite } from "@/lib/session";
import { LAST_LINE } from "@/lib/site";

/** The home page ends under the stars; every other page just ends. */
export default function Footer({ starry = false }: { starry?: boolean }) {
  if (starry) {
    return (
      <footer data-tv-footer className="starry-end relative mt-20 flex flex-col items-center overflow-hidden pb-9 pt-24 lg:mt-28 lg:pb-12 lg:pt-36">
        <Stars count={70} />
        <p className="script-light relative font-script text-[66px] leading-none lg:text-[96px]">{LAST_LINE}</p>
        <Heart className="beating-heart relative mt-5 h-6 w-6 fill-[#f5798b] text-[#f5798b]" aria-hidden="true" />
        <LockButton className="relative mt-12" />
      </footer>
    );
  }
  return (
    <footer
      data-tv-footer
      className="flex flex-wrap items-center justify-center gap-x-5 gap-y-1 px-5 py-6 text-[14px] text-white/55"
    >
      <span className="flex items-center gap-2">
        {LAST_LINE}
        <Heart className="h-4 w-4 text-[#ef7f8d]" strokeWidth={1.8} aria-hidden="true" />
      </span>
      <LockButton />
    </footer>
  );
}

function LockButton({ className = "" }: { className?: string }) {
  return (
    <button
      type="button"
      onClick={() => void lockSite().catch(() => {})}
      className={`flex h-10 items-center gap-1.5 rounded-full px-3 text-[14px] text-white/55 transition-colors hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#f47f8c] ${className}`}
    >
      <Lock className="h-3.5 w-3.5" strokeWidth={1.8} aria-hidden="true" />
      Lock the site
    </button>
  );
}
