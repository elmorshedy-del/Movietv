import { useQuery } from "@tanstack/react-query";
import { Heart, Tv, Users } from "lucide-react";
import { Link } from "react-router-dom";
import type { TvChannelSummary } from "@shared/tv";
import Billboard, { type Feature } from "@/components/tv/Billboard";
import { ChannelGridLoading } from "@/components/tv/ChannelGrid";
import ChannelsDown from "@/components/tv/ChannelsDown";
import { useGuide } from "@/components/tv/GuideProvider";
import HomeRow from "@/components/tv/HomeRow";
import type { OnNow } from "@/lib/guide";
import { nameForThisVisit } from "@/lib/her-name";
import { greetingAt, WELCOME_LINE } from "@/lib/site";
import { fetchHome, useChannels } from "@/lib/tv-api";
import { cn } from "@/lib/utils";
import { getFavoriteChannelIds, getRecentChannelIds, useChannelIds } from "@/lib/tv-preferences";

const HERO_BUTTON =
  "inline-flex h-12 items-center gap-2 rounded-full px-4 text-[14px] font-semibold transition-colors sm:gap-2.5 sm:px-6 sm:text-[15px] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#f47f8c] focus-visible:ring-offset-2 focus-visible:ring-offset-[#100b0c]";

export default function Index() {
  const home = useQuery({
    queryKey: ["tv", "home"],
    queryFn: ({ signal }) => fetchHome(signal),
    staleTime: 60_000,
  });
  const recents = useChannels(useChannelIds(getRecentChannelIds)).data?.channels ?? [];
  const favoriteIds = useChannelIds(getFavoriteChannelIds);
  const favorites = useChannels(favoriteIds).data?.channels ?? [];
  const rows = home.data?.rows ?? [];
  const { onNow } = useGuide();
  const feature = pickFeature(
    [...favorites, ...recents, ...rows.flatMap((row) => (row.kind === "channels" ? row.items : []))],
    onNow,
  );

  return (
    <div className="pb-14">
      <section
        className={cn(
          "relative overflow-hidden bg-[radial-gradient(90%_130%_at_78%_0%,rgba(168,66,84,.34),transparent_62%)]",
          feature && "lg:bg-none",
        )}
      >
        <div className="mx-auto grid w-full max-w-[1223px] gap-8 px-5 pb-8 pt-10 sm:px-7 lg:min-h-[500px] lg:items-center lg:py-10">
          <div className="relative z-10 lg:pointer-events-none">
            <p className="font-display text-[27px] leading-none text-[#f8f1ec] sm:text-[31px]">
              {greetingAt(new Date())}
            </p>
            <h1 className="mt-2 font-script text-[72px] leading-[0.95] text-[#f8a8ae] sm:text-[88px]">
              {nameForThisVisit()}
            </h1>
            <p className="mt-4 text-[16px] leading-6 text-white/75">{WELCOME_LINE}</p>
            <div className="mt-7 flex flex-wrap gap-2.5 sm:gap-3 lg:pointer-events-auto lg:w-fit">
              <Link to="/now" className={`${HERO_BUTTON} bg-[#e8707f] text-[#1c0a0d] hover:bg-[#f28793]`}>
                <Tv className="h-5 w-5" /> What's on now
              </Link>
              <Link
                to="/favorites"
                className={`${HERO_BUTTON} border border-white/20 bg-[#0d090a]/40 text-white/90 hover:bg-white/[0.08]`}
              >
                <Heart className="h-5 w-5" /> Your favorites
              </Link>
            </div>
          </div>
          {feature ? <Billboard {...feature} /> : null}
        </div>
      </section>

      <div className="mx-auto w-full max-w-[1223px] px-5 sm:px-7">
        <Link
          to="/watch-together"
          className="group flex items-center gap-4 rounded-2xl border border-[#ef7f8d]/20 bg-[linear-gradient(100deg,#3a1b22,#1c1214_75%)] p-4 transition-colors hover:border-[#ef7f8d]/50 sm:gap-5 sm:p-5"
        >
          <span className="grid h-12 w-12 shrink-0 place-items-center rounded-full bg-[#e8707f] text-[#1c0a0d]">
            <Users className="h-6 w-6" />
          </span>
          <span>
            <span className="block text-[17px] font-semibold text-white">Watch a movie with me</span>
            <span className="mt-0.5 block text-[15px] leading-6 text-white/65">
              Same movie, same moment. We can talk and chat while it plays.
            </span>
          </span>
        </Link>
      </div>

      {home.isPending ? (
        <div className="mx-auto w-full max-w-[1223px] px-5 pt-9 sm:px-7">
          <ChannelGridLoading />
        </div>
      ) : home.isError ? (
        <div className="mx-auto w-full max-w-[1223px] px-5 pt-9 sm:px-7">
          <ChannelsDown onRetry={() => void home.refetch()} />
        </div>
      ) : (
        <>
          <HomeRow row={{ id: "recent", title: "You watched these last", kind: "channels", items: recents }} />
          {favoriteIds.length ? (
            <HomeRow
              row={{ id: "favorites", title: "Your favorites", to: "/favorites", kind: "channels", items: favorites }}
            />
          ) : null}
          {rows.map((row) => (
            <HomeRow key={row.id} row={row} />
          ))}
        </>
      )}
    </div>
  );
}

/** Her own channels first; a show that has artwork and isn't about to end. */
function pickFeature(
  channels: TvChannelSummary[],
  onNow: (channelId: string) => OnNow | null,
): Feature | null {
  for (const channel of channels) {
    const current = onNow(channel.id);
    if (current?.programme.image && current.progress < 0.9) return { channel, onNow: current };
  }
  return null;
}
