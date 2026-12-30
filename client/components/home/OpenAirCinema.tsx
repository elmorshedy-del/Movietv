import { useEffect, useRef, useState, type ReactNode } from "react";
import { Heart, Play } from "lucide-react";
import { Link } from "react-router-dom";
import Artwork from "@/components/tv/Artwork";
import ChannelLogo from "@/components/tv/ChannelLogo";
import HeroButtons from "@/components/tv/HeroButtons";
import { nameForThisVisit } from "@/lib/her-name";
import type { Film } from "@/lib/home";
import { greetingAt, SITE_NAME, skyAt, WELCOME_LINE } from "@/lib/site";
import { cn } from "@/lib/utils";
import { HeartInTheSky, Stars, TheTwoOfUs } from "./Sky";

const EACH_FILM_MS = 8_000;
/** One size for the screen and its glow, so each picture is fetched once. */
const SCREEN_SIZES = "(min-width: 1024px) 700px, (min-width: 640px) 640px, 100vw";

const WIDTH = "mx-auto w-full max-w-[1280px] px-5 sm:px-7";
/** Greeting on the left and screen on the right; on phones, one above the other. */
const COLUMNS = "lg:grid lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)] lg:gap-x-10";

interface OpenAirCinemaProps {
  films: Film[];
  /** What's on now is still on its way, so there may be films in a moment. */
  isLoading: boolean;
}

/** Her greeting under tonight's sky, and what's on now on the big screen. */
export default function OpenAirCinema({ films, isLoading }: OpenAirCinemaProps) {
  const [failed, setFailed] = useState<string[]>([]);
  const playable = films.filter(({ onNow }) => !failed.includes(onNow.programme.image!));
  const [ready, setReady] = useState<string[]>([]);
  const { film, onScreen, seen, choose, hold } = useProjector(playable, ready);
  const now = new Date();

  /** Every film she has seen, and the one after, laid over each other so they can cross-fade. */
  const layers = (className: string, shown: string) =>
    playable
      .filter(({ channel }) => seen.includes(channel.id))
      .map(({ channel, onNow }) => (
        <Artwork
          key={channel.id + onNow.programme.image}
          image={onNow.programme.image!}
          sizes={SCREEN_SIZES}
          first={channel.id === film?.channel.id}
          onReady={() => setReady((list) => [...new Set([...list, channel.id + onNow.programme.image])])}
          onFail={() => setFailed((list) => [...list, onNow.programme.image!])}
          className={cn(
            "absolute",
            // The first one takes over as fast as the name fades; after that they melt slowly.
            ready.length > 1 ? "duration-[1600ms]" : "duration-700",
            className,
            channel.id === onScreen ? shown : "opacity-0",
          )}
        />
      ));

  return (
    <section data-tv-cinema data-sky={skyAt(now)} className="cinema-sky relative -mt-[64px] overflow-hidden pt-[64px]" {...hold}>
      <Stars className="cinema-stars bottom-[35%]" clearMiddle />
      <HeartInTheSky className="absolute left-1/2 top-[52px] w-[min(92vw,460px)] -translate-x-1/2 opacity-70 lg:left-[max(-10px,calc(50%-690px))] lg:top-[56px] lg:w-[560px] lg:translate-x-0 lg:opacity-60" />

      <div className={cn("relative", WIDTH, COLUMNS)}>
        <div className="relative z-10 pt-8 lg:self-center lg:pb-20 lg:pt-10">
          <p className="font-display text-[23px] italic leading-none text-[#f8f1ec]/90 lg:text-[30px]">{greetingAt(now)}</p>
          <h1 className="script-light mt-1.5 w-fit whitespace-nowrap font-script text-[clamp(76px,25.5vw,150px)] leading-[0.98] lg:mt-3 lg:text-[clamp(104px,10.6vw,136px)]">
            {nameForThisVisit()}
          </h1>
          <p className="text-[15px] leading-6 text-white/75 lg:mt-4 lg:text-[18px]">{WELCOME_LINE}</p>
          <div className="mt-5 flex flex-wrap gap-2 sm:gap-3 lg:mt-8">
            <HeroButtons />
          </div>
        </div>

        <div className="relative mx-auto mt-12 w-full max-w-[640px] lg:mx-0 lg:mt-14 lg:max-w-none">
          {/* The show's own colours light up the air around the screen. */}
          {layers("screen-air inset-0 aspect-video w-full", "opacity-80")}
          <CinemaScreen film={film}>
            {/* The site's name stays up until the first picture is there to take its place. */}
            <span
              className={cn(
                "absolute inset-0 flex items-center justify-center gap-3 font-script text-[54px] text-[#f5e7df] transition-opacity duration-700 lg:text-[84px]",
                onScreen && "opacity-0",
              )}
            >
              <span className={cn("flex items-center gap-3", isLoading && "motion-safe:animate-pulse")}>
                {SITE_NAME}
                <Heart className="h-7 w-7 -rotate-6 text-[#ef6f7d] lg:h-11 lg:w-11" strokeWidth={1.6} />
              </span>
            </span>
            {layers("inset-0 h-full w-full", "opacity-100")}
          </CinemaScreen>
          <span className="screen-leg left-[13%]" />
          <span className="screen-leg right-[13%]" />
        </div>
      </div>

      <Hill>{layers("ground-light", "opacity-75")}</Hill>

      <div className="relative z-[3] bg-[#0d090a] pb-3 lg:pb-8">
        <div className={cn(WIDTH, COLUMNS)}>
          <div className={cn("lg:col-start-2 lg:-mt-7", (film || isLoading) && "min-h-[84px] lg:min-h-[92px]")}>
            {film ? <NowShowing film={film} films={playable} onChoose={choose} /> : null}
          </div>
        </div>
      </div>
    </section>
  );
}

/** Goes through the films by itself until she picks one; waits while she is looking. */
function useProjector(films: Film[], ready: string[]) {
  const [chosen, setChosen] = useState<string>();
  const [seen, setSeen] = useState<string[]>([]);
  const [waiting, setWaiting] = useState(false);
  const [byHand, setByHand] = useState(false);
  const lastOnScreen = useRef<string>();

  // The list changes as shows end, so the place in it is kept by channel.
  const index = Math.max(0, films.findIndex(({ channel }) => channel.id === chosen));
  const film: Film | undefined = films[index];
  const next = films.length > 1 ? films[(index + 1) % films.length] : undefined;

  const show = (id: string) => {
    if (film) setSeen((list) => [...new Set([...list, film.channel.id, id])]);
    setChosen(id);
  };

  // A picture only takes over once it is all there; until then the last one stays.
  const isReady = ({ channel, onNow }: Film) => ready.includes(channel.id + onNow.programme.image);
  if (film && isReady(film)) lastOnScreen.current = film.channel.id;
  const onScreen = films.find((each) => each.channel.id === lastOnScreen.current && isReady(each))?.channel.id;

  const nextId = next?.channel.id;
  const nextIsReady = next !== undefined && isReady(next);
  useEffect(() => {
    if (!nextId || !nextIsReady || waiting || byHand || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const timer = setInterval(() => {
      if (!document.hidden) show(nextId);
    }, EACH_FILM_MS);
    return () => clearInterval(timer);
  }, [nextId, nextIsReady, waiting, byHand]);

  return {
    film,
    onScreen,
    // The next one is fetched ahead for its turn, but never beside the one she is waiting for.
    seen: [...seen, film?.channel.id, onScreen && onScreen === film?.channel.id ? nextId : undefined],
    choose: (id: string) => {
      setByHand(true);
      show(id);
    },
    hold: {
      onPointerEnter: (event: React.PointerEvent) => event.pointerType === "mouse" && setWaiting(true),
      onPointerLeave: () => setWaiting(false),
      onFocus: () => setWaiting(true),
      onBlur: () => setWaiting(false),
    },
  };
}

function CinemaScreen({ film, children }: { film?: Film; children: ReactNode }) {
  const className = "cinema-screen relative z-[1] block aspect-video overflow-hidden rounded-[10px] lg:rounded-[14px]";
  if (!film) return <div className={className}>{children}</div>;
  return (
    // The line under the screen is the same link, with words.
    <Link to={watchLink(film)} tabIndex={-1} aria-hidden="true" className={className}>
      {children}
      <span className="screen-sheen absolute inset-0" />
    </Link>
  );
}

function Hill({ children }: { children: ReactNode }) {
  const overScreen = (content: ReactNode) => (
    <div className={cn("absolute inset-0", WIDTH, COLUMNS)}>
      <div className="relative h-full lg:col-start-2">{content}</div>
    </div>
  );
  return (
    <div className="relative z-[2] -mt-1 h-[86px] sm:h-[120px] lg:h-[128px]" aria-hidden="true">
      {overScreen(children)}
      <svg viewBox="0 0 1440 160" preserveAspectRatio="none" className="absolute inset-0 h-full w-full">
        <path d="M0 74C220 24 420 92 700 66S1180 18 1440 62V160H0Z" fill="#1d0d15" fillOpacity=".82" />
        <path d="M0 116C260 84 520 88 800 62s460 0 640 44v54H0Z" fill="#0d090a" />
      </svg>
      {overScreen(
        <TheTwoOfUs className="absolute bottom-[14px] left-1/2 w-[122px] -translate-x-1/2 sm:w-[190px] lg:bottom-[34px] lg:w-[214px]" />,
      )}
    </div>
  );
}

function NowShowing({ film, films, onChoose }: { film: Film; films: Film[]; onChoose: (id: string) => void }) {
  const { channel, onNow } = film;
  return (
    <>
      <Link
        to={watchLink(film)}
        data-tv-film
        className="group flex items-center gap-4 rounded-xl outline-none focus-visible:ring-2 focus-visible:ring-[#f47f8c] focus-visible:ring-offset-4 focus-visible:ring-offset-[#0d090a]"
      >
        <span className="min-w-0 flex-1">
          <span className="flex h-[22px] items-center gap-2.5 text-[13px] text-white/65">
            <span className="live-dot" aria-hidden="true" />
            <span className="sr-only">On now on {channel.label}:</span>
            <span aria-hidden="true">
              <ChannelLogo key={channel.id} channel={channel} small className="text-[8px] lg:text-[9px]" />
            </span>
            {onNow.timeLeft}
          </span>
          <span className="mt-1 block truncate font-display text-[25px] leading-[1.25] text-[#f8f1ec] lg:text-[32px]">
            {onNow.programme.title}
          </span>
        </span>
        <span className="grid h-[54px] w-[54px] shrink-0 place-items-center rounded-full bg-[#f8f1ec] text-[#1c0a0d] transition-transform duration-200 motion-safe:group-hover:scale-105">
          <Play className="ml-0.5 h-[22px] w-[22px] fill-current" aria-hidden="true" />
        </span>
      </Link>
      {films.length > 1 ? (
        <div className="mt-1 flex gap-1.5">
          {films.map((each) => (
            // Thin to look at, but tall enough for a thumb.
            <button
              key={each.channel.id}
              type="button"
              aria-label={`Show ${each.onNow.programme.title}`}
              aria-pressed={each === film}
              onClick={() => onChoose(each.channel.id)}
              className="group h-7 flex-1 outline-none"
            >
              <span
                className={cn(
                  "block h-[3px] rounded-full group-focus-visible:ring-2 group-focus-visible:ring-[#f47f8c] group-focus-visible:ring-offset-4 group-focus-visible:ring-offset-[#0d090a]",
                  each === film ? "rose-gradient" : "bg-white/15 group-hover:bg-white/35",
                )}
              />
            </button>
          ))}
        </div>
      ) : null}
    </>
  );
}

const watchLink = ({ channel }: Film) => `/watch/${encodeURIComponent(channel.id)}`;
