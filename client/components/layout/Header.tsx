import { useEffect, useState } from "react";
import { Heart, Menu } from "lucide-react";
import { Link, useLocation } from "react-router-dom";
import { Sheet, SheetClose, SheetContent, SheetDescription, SheetTitle, SheetTrigger } from "@/components/ui/sheet";
import { SITE_NAME } from "@/lib/site";
import { cn } from "@/lib/utils";
import SearchDialog from "./SearchDialog";

const NAV_LINKS = [
  { label: "Home", to: "/" },
  { label: "What's on now", to: "/now" },
  { label: "Watch Together", to: "/watch-together" },
];
/** The phone menu has room to spell out what the heart is. */
const PHONE_LINKS = [...NAV_LINKS, { label: "Your favorites", to: "/favorites" }];

const ICON_BUTTON =
  "grid h-11 w-11 place-items-center rounded-full text-white/85 transition-colors hover:bg-white/[0.08] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#f47f8c] [&_svg]:h-[22px] [&_svg]:w-[22px]";

export default function Header() {
  const { pathname } = useLocation();
  const scrolled = useScrolled();
  // At the top of the home page the sky goes all the way up.
  const overSky = pathname === "/" && !scrolled;
  // "What's on now" stays lit while she looks at one kind of channel.
  const isCurrent = (to: string) => pathname === to || (to === "/now" && pathname.startsWith("/now/"));

  return (
    <header
      data-tv-header
      className={cn(
        "sticky top-0 z-50 h-[64px] border-b transition-colors duration-300",
        overSky ? "border-transparent" : "border-white/[0.05] bg-[#100b0c]/95 backdrop-blur-md",
      )}
    >
      <div className="mx-auto flex h-full w-full max-w-[1280px] items-center pl-5 pr-3 sm:pl-7 sm:pr-5">
        <Link
          to="/"
          data-tv-logo
          className="mr-auto flex shrink-0 items-center gap-1.5 font-script text-[34px] leading-none text-[#f5e7df] md:mr-9"
        >
          {SITE_NAME}
          <Heart className="h-5 w-5 -rotate-6 text-[#ef6f7d]" strokeWidth={1.7} aria-hidden="true" />
        </Link>

        <nav aria-label="Main" className="hidden flex-1 items-center gap-1 md:flex">
          {NAV_LINKS.map(({ label, to }) => (
            <Link
              key={to}
              to={to}
              aria-current={isCurrent(to) ? "page" : undefined}
              className={cn(
                "flex h-10 items-center whitespace-nowrap rounded-full px-3.5 text-[14px] font-medium text-white/70 transition-colors hover:text-white",
                isCurrent(to) && "bg-white/[0.08] text-white",
              )}
            >
              {label}
            </Link>
          ))}
        </nav>

        <SearchDialog className={ICON_BUTTON} />
        <Link
          to="/favorites"
          aria-label="Your favorites"
          aria-current={pathname === "/favorites" ? "page" : undefined}
          className={cn(ICON_BUTTON, pathname === "/favorites" && "text-[#ef7f8d]")}
        >
          <Heart strokeWidth={1.8} className={pathname === "/favorites" ? "fill-current" : undefined} />
        </Link>

        <Sheet>
          <SheetTrigger aria-label="Open menu" className={cn(ICON_BUTTON, "md:hidden")}>
            <Menu strokeWidth={1.8} />
          </SheetTrigger>
          <SheetContent side="right" className="w-72 overflow-y-auto border-white/10 bg-[#100b0c]">
            <SheetTitle className="sr-only">Menu</SheetTitle>
            <SheetDescription className="sr-only">All the pages of this site.</SheetDescription>
            <nav aria-label="Menu" className="mt-8 flex flex-col">
              {PHONE_LINKS.map(({ label, to }) => (
                <SheetClose key={to} asChild>
                  <Link
                    to={to}
                    aria-current={isCurrent(to) ? "page" : undefined}
                    className={cn(
                      "py-3 text-[17px] font-medium text-white/75 transition-colors hover:text-white",
                      isCurrent(to) && "text-[#f0a0aa]",
                    )}
                  >
                    {label}
                  </Link>
                </SheetClose>
              ))}
            </nav>
          </SheetContent>
        </Sheet>
      </div>
    </header>
  );
}

function useScrolled(): boolean {
  const [scrolled, setScrolled] = useState(() => window.scrollY > 24);
  useEffect(() => {
    const look = () => setScrolled(window.scrollY > 24);
    look();
    window.addEventListener("scroll", look, { passive: true });
    return () => window.removeEventListener("scroll", look);
  }, []);
  return scrolled;
}
