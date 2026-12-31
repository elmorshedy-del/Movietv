import { useCallback, useEffect, useRef, useState } from "react";
import { ChevronLeft, Mic, MicOff } from "lucide-react";
import { toast } from "sonner";
import { cn } from "@/lib/utils";
import { isAppleTouchDevice } from "@/watch/device";
import { useMovieUpload } from "@/watch/use-movie-upload";
import { useSound } from "@/watch/use-sound";
import { useWatchRoom } from "@/watch/use-watch-room";
import ChatPanel from "./ChatPanel";
import KeepWatching from "./KeepWatching";
import Library from "./Library";
import MessageCard from "./MessageCard";
import Player from "./Player";
import UploadProgress from "./UploadProgress";
import { RoseButton } from "./ui";

interface RoomProps {
  hasStorage: boolean;
  hasCatalog: boolean;
  onReopen: () => void;
}

const showError = (message: string) => toast.error(message);

/** Their movies, and once one is chosen the movie itself, with chat and voice. */
export default function Room({ hasStorage, hasCatalog, onReopen }: RoomProps) {
  const room = useWatchRoom(showError);
  const { media, voice, turnOn, toggleMic, syncRef } = useSound(room, showError);
  const upload = useMovieUpload(
    useCallback((title: string) => toast.success(`“${title}” is ready to watch.`), []),
  );
  const [expanded, setExpanded] = useState(false);
  const [chatOpen, setChatOpen] = useState(true);
  const stageRef = useRef<HTMLDivElement>(null);
  const { status, me, partner, playback } = room;
  const movie = playback?.movie ?? null;
  const partnerHere = partner?.connected ?? false;

  // The other one may have opened it while this page was scrolled down.
  const inMovie = movie !== null && media !== null;
  useEffect(() => {
    if (inMovie) window.scrollTo({ top: 0 });
  }, [inMovie]);

  // Bigger picture. iPhones can only make the bare video full screen, which
  // would hide the chat, so there the room itself fills the page instead.
  const toggleExpanded = useCallback(() => {
    if (expanded) {
      if (document.fullscreenElement) void document.exitFullscreen();
      setExpanded(false);
      return;
    }
    setExpanded(true);
    setChatOpen(window.innerWidth < window.innerHeight);
    if (!isAppleTouchDevice()) void stageRef.current?.requestFullscreen?.().catch(() => {});
  }, [expanded]);

  useEffect(() => {
    const onChange = () => {
      if (!document.fullscreenElement) {
        setExpanded(false);
        setChatOpen(true);
      }
    };
    document.addEventListener("fullscreenchange", onChange);
    return () => document.removeEventListener("fullscreenchange", onChange);
  }, []);

  useEffect(() => {
    if (!movie && document.fullscreenElement) void document.exitFullscreen();
    if (!movie) setExpanded(false);
  }, [movie]);

  useEffect(() => {
    if (!expanded) {
      setChatOpen(true);
      return;
    }
    const previous = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = previous;
    };
  }, [expanded]);

  // Phones dim and lock after a while without touches; not during a movie.
  const playing = playback?.wantsPlaying ?? false;
  useEffect(() => {
    if (!playing || !("wakeLock" in navigator)) return;
    let lock: WakeLockSentinel | null = null;
    let done = false;
    const request = () => {
      if (document.hidden) return;
      navigator.wakeLock
        .request("screen")
        .then((granted) => {
          if (done) void granted.release();
          else lock = granted;
        })
        .catch(() => {});
    };
    request();
    document.addEventListener("visibilitychange", request);
    return () => {
      done = true;
      document.removeEventListener("visibilitychange", request);
      void lock?.release();
    };
  }, [playing]);

  if (status === "moved") {
    return (
      <MessageCard title="It's open in another tab" action="Watch here instead" onAction={onReopen}>
        So it stopped here.
      </MessageCard>
    );
  }
  if (status === "full") {
    return (
      <MessageCard title="It's already open on two screens" action="Try again" onAction={onReopen}>
        Close it on one of them and it opens here.
      </MessageCard>
    );
  }

  const offline = status !== "joined";
  const partnerOnMic = !offline && partnerHere && voice.connected && partner!.micOn;
  const whoIsHere = (
    <>
      <p role="status" className="mr-auto flex h-10 items-center gap-2 text-sm text-white/75 sm:mr-0">
        {partnerOnMic ? (
          <Mic className="h-4 w-4 text-[#f9a3ac]" aria-hidden="true" />
        ) : (
          <span
            className={cn(
              "h-2 w-2 rounded-full",
              offline ? "animate-pulse bg-amber-300" : partnerHere ? "bg-emerald-400" : "bg-white/30",
            )}
          />
        )}
        {status === "connecting"
          ? "Connecting…"
          : status === "reconnecting"
            ? "Reconnecting…"
            : partnerOnMic
              ? voice.partnerSpeaking
                ? "Talking…"
                : "On the mic"
              : partnerHere
                ? "You're both here"
                : "Just you for now"}
      </p>
      {partnerHere || voice.micOn ? (
        <RoseButton
          quiet={!voice.micOn}
          aria-pressed={voice.micOn}
          aria-label={voice.micOn ? "Mic is on" : "Talk"}
          className="max-sm:w-11 max-sm:px-0"
          onClick={toggleMic}
        >
          {voice.micOn ? <Mic className="h-4 w-4" /> : <MicOff className="h-4 w-4" />}
          <span className="max-sm:hidden">{voice.micOn ? "Mic is on" : "Talk"}</span>
        </RoseButton>
      ) : null}
    </>
  );
  const chat = (className: string) => (
    <ChatPanel
      messages={room.messages}
      myId={me?.clientId}
      disabled={offline}
      onSend={room.sendChat}
      className={className}
    />
  );

  if (!movie || !media) {
    return (
      <div
        // Any tap will do to allow sound, so that a movie the other one picks
        // can start here too. One that is already open waits for its own button.
        onClickCapture={movie ? undefined : turnOn}
        className={cn(
          "mx-auto grid min-h-[72vh] w-full max-w-[1280px] content-start gap-8 px-5 pb-14 pt-6 sm:px-7 lg:pt-10",
          partnerHere && "lg:grid-cols-[minmax(0,1fr)_330px]",
        )}
      >
        <Library
          beside={whoIsHere}
          libraryVersion={room.libraryVersion}
          currentMovieId={movie?.id ?? null}
          hasStorage={hasStorage}
          hasCatalog={hasCatalog}
          disabled={offline}
          upload={upload}
          onSelect={(movieId) => {
            turnOn();
            if (movieId !== movie?.id) room.selectMovie(movieId);
          }}
        >
          {movie ? <KeepWatching room={room} onWatch={turnOn} /> : null}
          {upload.status ? <UploadProgress upload={upload} /> : null}
        </Library>
        {partnerHere
          ? chat("h-[min(60vh,460px)] rounded-2xl border border-white/[0.07] lg:sticky lg:top-[88px] lg:h-[560px]")
          : null}
      </div>
    );
  }

  return (
    <div className="mx-auto w-full max-w-[1280px] lg:px-7 lg:py-6">
      <div className="flex flex-wrap items-center gap-x-4 gap-y-1 px-5 py-3 lg:px-0 lg:pb-4 lg:pt-0">
        <div className="mr-auto min-w-0 basis-full sm:flex-1 sm:basis-0">
          <button
            type="button"
            disabled={offline}
            onClick={() => room.selectMovie(null)}
            className="-ml-1.5 inline-flex h-8 items-center gap-0.5 text-sm text-white/65 hover:text-white"
          >
            <ChevronLeft className="h-4 w-4" /> All movies
          </button>
          <h1 className="truncate font-display text-xl text-white sm:text-2xl">{movie.title}</h1>
        </div>
        {whoIsHere}
      </div>

      <div
        ref={stageRef}
        className={cn(
          "bg-black",
          expanded
            ? "fixed inset-0 z-[60] flex h-[100dvh] w-screen landscape:flex-row portrait:flex-col"
            : "grid border-white/[0.07] lg:grid-cols-[minmax(0,1fr)_330px] lg:overflow-hidden lg:rounded-2xl lg:border",
        )}
      >
        <div
          className={cn(
            "grid min-h-0 min-w-0",
            expanded
              ? "flex-1 portrait:aspect-video portrait:flex-none"
              : "sticky top-[62px] z-10 aspect-video lg:static",
            expanded && !chatOpen && "portrait:flex-1",
          )}
        >
          <Player
            room={room}
            media={media}
            micOn={voice.micOn}
            partnerSpeaking={voice.partnerSpeaking}
            syncRef={syncRef}
            onToggleMic={toggleMic}
            expanded={expanded}
            onToggleExpanded={toggleExpanded}
            chatOpen={chatOpen}
            onToggleChat={() => setChatOpen((open) => !open)}
          />
        </div>
        {chatOpen
          ? chat(
              expanded
                ? "landscape:w-[min(330px,40vw)] portrait:flex-1"
                : "h-[min(52vh,460px)] border-white/[0.07] max-lg:border-t lg:h-0 lg:min-h-full lg:border-l",
            )
          : null}
      </div>

      {upload.status ? (
        <div className="px-5 pt-5 lg:px-0">
          <UploadProgress upload={upload} />
        </div>
      ) : null}
    </div>
  );
}
