import { useQuery } from "@tanstack/react-query";
import Kinds from "@/components/home/Kinds";
import OpenAirCinema from "@/components/home/OpenAirCinema";
import StartingSoon from "@/components/home/StartingSoon";
import WatchWithMe from "@/components/home/WatchWithMe";
import { ChannelGridLoading } from "@/components/tv/ChannelGrid";
import ChannelsDown from "@/components/tv/ChannelsDown";
import { useGuide } from "@/components/tv/GuideProvider";
import HomeRow from "@/components/tv/HomeRow";
import { pickFilms } from "@/lib/home";
import { fetchHome, useChannels } from "@/lib/tv-api";
import { getFavoriteChannelIds, getRecentChannelIds, useChannelIds } from "@/lib/tv-preferences";

export default function Index() {
  const home = useQuery({
    queryKey: ["tv", "home"],
    queryFn: ({ signal }) => fetchHome(signal),
    staleTime: 60_000,
  });
  const recents = useChannels(useChannelIds(getRecentChannelIds)).data?.channels ?? [];
  const favorites = useChannels(useChannelIds(getFavoriteChannelIds)).data?.channels ?? [];
  const rows = home.data?.rows ?? [];
  const { onNow, at, isLoading } = useGuide();
  const films = pickFilms([...favorites, ...recents], rows, onNow, at);

  return (
    <>
      <OpenAirCinema films={films} isLoading={home.isPending || (home.isSuccess && isLoading)} />

      <HomeRow row={{ id: "recent", title: "Recently watched", items: recents }} />
      <HomeRow row={{ id: "favorites", title: "Your favorites", to: "/favorites", items: favorites }} />

      {home.isSuccess ? (
        <Kinds rows={rows} onScreen={films.map(({ channel }) => channel.id)} />
      ) : (
        <div className="mx-auto w-full max-w-[1280px] px-5 pt-9 sm:px-7">
          {home.isError ? <ChannelsDown onRetry={() => void home.refetch()} /> : <ChannelGridLoading />}
        </div>
      )}

      <WatchWithMe />
      <StartingSoon rows={rows} />
    </>
  );
}
