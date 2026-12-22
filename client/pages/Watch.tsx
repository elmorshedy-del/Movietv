import { useCallback, useEffect, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { ArrowLeft, Heart, RotateCw } from "lucide-react";
import { useNavigate, useParams } from "react-router-dom";
import Artwork from "@/components/tv/Artwork";
import ChannelLogo from "@/components/tv/ChannelLogo";
import ChannelsDown from "@/components/tv/ChannelsDown";
import { useGuide } from "@/components/tv/GuideProvider";
import HomeRow from "@/components/tv/HomeRow";
import LivePlayer from "@/components/tv/LivePlayer";
import ProgressBar from "@/components/tv/ProgressBar";
import { RoseButton } from "@/components/watch/ui";
import { artworkUrl } from "@/lib/artwork";
import { brandBackground } from "@/lib/channel-brand";
import { formatClock, formatRange } from "@/lib/guide";
import { fetchPlayback, useSection, useTimeline } from "@/lib/tv-api";
import { isFavoriteChannel, recordRecentChannel, toggleFavoriteChannel } from "@/lib/tv-preferences";

export default function Watch() {
  const { channelId = "" } = useParams();
  // Changing channel starts afresh rather than carrying over the last one's state.
  return <WatchChannel key={channelId} channelId={channelId} />;
}

function WatchChannel({ channelId }: { channelId: string }) {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const guide = useGuide();
  const onNow = guide.onNow(channelId);
  const comingUp = (useTimeline().data?.channels[channelId] ?? [])
    .filter((programme) => programme.startsAt > guide.at)
    .slice(0, 4);
  const [variant, setVariant] = useState(0);
  const [favorite, setFavorite] = useState(() => isFavoriteChannel(channelId));
  const [playbackExhausted, setPlaybackExhausted] = useState(false);

  useEffect(() => {
    window.scrollTo(0, 0);
  }, []);

  const all = useSection("all");
  const playback = useQuery({
    queryKey: ["tv", "playback", channelId, variant],
    queryFn: ({ signal }) => fetchPlayback(channelId, variant, signal),
    enabled: Boolean(channelId),
    retry: false,
  });

  useEffect(() => {
    if (playback.data?.channel.id) recordRecentChannel(playback.data.channel.id);
  }, [playback.data?.channel.id]);

  const tryNextVariant = useCallback(() => {
    const data = playback.data;
    if (!data) return;
    const next = data.variantIndex + 1;
    if (next < data.variantCount) setVariant(next);
    else setPlaybackExhausted(true);
  }, [playback.data]);

  const startOver = () => {
    setPlaybackExhausted(false);
    setVariant(0);
    // Links to a live channel expire, so ask for new ones.
    void queryClient.resetQueries({ queryKey: ["tv", "playback", channelId] });
  };

  const goBack = () => {
    // React Router numbers its entries; 0 means she opened this page directly.
    if (window.history.state?.idx > 0) navigate(-1);
    else navigate("/");
  };

  const channels = all.data?.channels ?? [];
  const channel = playback.data?.channel ?? channels.find(({ id }) => id === channelId);
  const name = channel?.label ?? "This channel";
  const kind = channel?.sections[channel.sections.length - 1];
  const others = channels.filter((other) => other.id !== channelId && (!kind || other.sections.includes(kind)));
  const failed = playback.isError || playbackExhausted;

  return (
    <div className="pb-14">
      <div className="mx-auto w-full max-w-[1120px] px-5 pt-5 sm:px-7">
        <button
          type="button"
          onClick={goBack}
          className="-ml-2 mb-3 flex h-10 items-center gap-2 rounded-full px-2 text-[15px] font-medium text-white/70 transition-colors hover:text-white"
        >
          <ArrowLeft className="h-5 w-5" /> Back
        </button>

        {failed && all.isError ? (
          <ChannelsDown
            onRetry={() => {
              void all.refetch();
              startOver();
            }}
          />
        ) : failed ? (
          <div
            role="status"
            className="grid min-h-[260px] w-full place-items-center rounded-2xl border border-white/[0.07] bg-[#1a1113] p-8 text-center sm:min-h-[380px]"
          >
            <div>
              <p className="text-xl font-semibold text-white">{name} isn't working right now.</p>
              <p className="mt-2 text-[15px] leading-6 text-white/65">
                {others.length ? "Try it again, or pick another channel below." : "Try it again in a few minutes."}
              </p>
              <RoseButton className="mt-5" onClick={startOver}>
                <RotateCw className="h-4 w-4" /> Try again
              </RoseButton>
            </div>
          </div>
        ) : playback.data?.preview ? (
          <div className="relative aspect-video w-full overflow-hidden rounded-2xl" style={{ background: brandBackground(channelId) }}>
            {onNow?.programme.image ? (
              <Artwork
                key={onNow.programme.image}
                image={onNow.programme.image}
                sizes="(min-width: 1120px) 1064px, 100vw"
                className="absolute inset-0 h-full w-full"
              />
            ) : (
              <span className="absolute inset-0 grid place-items-center pb-12">
                <ChannelLogo channel={playback.data.channel} className="text-[26px] sm:text-[48px]" />
              </span>
            )}
            <p
              role="status"
              className="absolute inset-x-0 bottom-0 bg-[linear-gradient(transparent,rgba(8,4,5,.92)_55%)] px-5 pb-4 pt-14 text-[15px] font-medium text-white sm:px-6 sm:pb-5"
            >
              Preview. The channel plays here once the TV subscription is back.
            </p>
          </div>
        ) : playback.data ? (
          <LivePlayer
            source={playback.data}
            poster={onNow?.programme.image && artworkUrl(onNow.programme.image, 1280)}
            onFatal={tryNextVariant}
          />
        ) : (
          <div className="aspect-video w-full animate-pulse rounded-2xl bg-white/[0.04]" />
        )}

        {channel ? (
          <div className="mt-6 flex flex-wrap items-start justify-between gap-x-10 gap-y-6">
            <div className="min-w-0 flex-1 basis-[320px]">
              {onNow ? (
                <h1 className="flex">
                  <span className="sr-only">{name}</span>
                  <ChannelLogo channel={channel} className="items-start text-[13px]" />
                </h1>
              ) : (
                <h1 className="font-display text-[28px] leading-tight text-white sm:text-[34px]">{name}</h1>
              )}
              {onNow ? (
                <>
                  <p className="mt-3 font-display text-[28px] leading-tight text-white sm:text-[34px]">
                    {onNow.programme.title}
                  </p>
                  <p className="mt-2 text-[15px] text-white/70">
                    {[onNow.programme.episode, formatRange(onNow.programme), onNow.timeLeft].filter(Boolean).join(" · ")}
                  </p>
                  <ProgressBar value={onNow.progress} className="mt-3.5 max-w-md" />
                  {onNow.programme.description ? (
                    <p className="mt-4 max-w-2xl text-[15px] leading-6 text-white/75">{onNow.programme.description}</p>
                  ) : null}
                </>
              ) : null}
              <RoseButton
                quiet
                className="mt-5"
                aria-pressed={favorite}
                onClick={() => setFavorite(toggleFavoriteChannel(channelId))}
              >
                <Heart className={favorite ? "h-4 w-4 fill-[#ef7f8d] text-[#ef7f8d]" : "h-4 w-4"} />
                {favorite ? "In your favorites" : "Add to favorites"}
              </RoseButton>
            </div>
            {comingUp.length ? (
              <section aria-labelledby="coming-up" className="w-full md:w-[340px]">
                <h2 id="coming-up" className="text-[17px] font-semibold text-white">
                  Coming up
                </h2>
                <ol className="mt-2 divide-y divide-white/[0.07]">
                  {comingUp.map((programme) => (
                    <li key={programme.startsAt} className="flex gap-4 py-3">
                      <span className="w-[68px] shrink-0 text-[14px] leading-5 text-white/55">
                        {formatClock(programme.startsAt)}
                      </span>
                      <span className="min-w-0">
                        <span className="block text-[15px] font-medium leading-5 text-white/90">{programme.title}</span>
                        {programme.episode ? (
                          <span className="block text-[13px] leading-5 text-white/55">{programme.episode}</span>
                        ) : null}
                      </span>
                    </li>
                  ))}
                </ol>
              </section>
            ) : null}
          </div>
        ) : null}
      </div>

      <div className="mx-auto w-full max-w-[1120px]">
        <HomeRow row={{ id: "others", title: "Other channels", kind: "channels", items: others }} />
      </div>
    </div>
  );
}
