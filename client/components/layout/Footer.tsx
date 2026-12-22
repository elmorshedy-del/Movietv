import { Heart } from "lucide-react";

export default function Footer() {
  return (
    <footer data-tv-footer className="flex items-center justify-center gap-2 px-5 py-6 text-[14px] text-white/55">
      Made for you, with love
      <Heart className="h-4 w-4 text-[#ef7f8d]" strokeWidth={1.8} aria-hidden="true" />
    </footer>
  );
}
