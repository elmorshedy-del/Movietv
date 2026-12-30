import { Heart, Lock } from "lucide-react";
import { lockSite } from "@/lib/session";

export default function Footer() {
  return (
    <footer
      data-tv-footer
      className="flex flex-wrap items-center justify-center gap-x-5 gap-y-1 px-5 py-6 text-[14px] text-white/55"
    >
      <span className="flex items-center gap-2">
        Made for you, with love
        <Heart className="h-4 w-4 text-[#ef7f8d]" strokeWidth={1.8} aria-hidden="true" />
      </span>
      <button
        type="button"
        onClick={() => void lockSite().catch(() => {})}
        className="flex h-9 items-center gap-1.5 rounded-full px-3 transition-colors hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#f47f8c]"
      >
        <Lock className="h-3.5 w-3.5" strokeWidth={1.8} aria-hidden="true" />
        Lock the site
      </button>
    </footer>
  );
}
