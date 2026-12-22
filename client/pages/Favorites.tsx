import { Heart } from "lucide-react";
import ChannelGrid, { ChannelGridLoading } from "@/components/tv/ChannelGrid";
import ChannelsDown from "@/components/tv/ChannelsDown";
import PageHeading from "@/components/tv/PageHeading";
import { useChannels } from "@/lib/tv-api";
import { getFavoriteChannelIds, useChannelIds } from "@/lib/tv-preferences";

export default function Favorites() {
  const ids = useChannelIds(getFavoriteChannelIds);
  const favorites = useChannels(ids);

  return (
    <div className="mx-auto w-full max-w-[1223px] px-5 pb-16 sm:px-7">
      <PageHeading>Your favorites</PageHeading>
      {!ids.length ? (
        <div className="flex max-w-lg items-start gap-4 rounded-2xl border border-white/[0.07] bg-[#1a1113] p-6">
          <Heart className="mt-0.5 h-6 w-6 shrink-0 text-[#ef7f8d]" />
          <div>
            <p className="text-lg font-semibold text-white">Nothing here yet</p>
            <p className="mt-1 text-[15px] leading-6 text-white/65">
              Open a channel you like and tap the heart. It stays here, on this device.
            </p>
          </div>
        </div>
      ) : favorites.isPending ? (
        <ChannelGridLoading />
      ) : favorites.isError ? (
        <ChannelsDown onRetry={() => void favorites.refetch()} />
      ) : favorites.data.channels.length ? (
        <ChannelGrid channels={favorites.data.channels} />
      ) : (
        <p className="text-[15px] text-white/65">None of your favorites are on right now.</p>
      )}
    </div>
  );
}
