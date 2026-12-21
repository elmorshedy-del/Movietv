import { useCallback, useEffect, useRef, useState } from "react";
import { Mic, MicOff, Phone } from "lucide-react";
import { toast } from "sonner";
import { cn } from "@/lib/utils";
import { isAppleTouchDevice } from "@/watch/device";
import type { MediaElements } from "@/watch/media-elements";
import type { PlayerSync } from "@/watch/player-sync";
import { useMovieUpload } from "@/watch/use-movie-upload";
import { useWatchRoom } from "@/watch/use-watch-room";
import { VoiceCall, type VoiceState } from "@/watch/voice-call";
import ChatPanel from "./ChatPanel";
import { EntranceCard } from "./Entrance";
import Library from "./Library";
import Player from "./Player";
import { RoseButton } from "./ui";

interface RoomProps {
  name: string;
  media: MediaElements;
  hasStorage: boolean;
  onLeave: (reason: "left" | "signed-out") => void;
}

const showError = (message: string) => toast.error(message);
const NO_VOICE: VoiceState = { connected: false, micOn: false, partnerSpeaking: false };

export default function Room({ name, media, hasStorage, onLeave }: RoomProps) {
  const room = useWatchRoom(name, showError);
  const upload = useMovieUpload(
    useCallback((title: string) => toast.success(`“${title}” is ready to watch.`), []),
  );
  const [voice, setVoice] = useState<VoiceState>(NO_VOICE);
  const [expanded, setExpanded] = useState(false);
  const [chatOpen, setChatOpen] = useState(true);
  const stageRef = useRef<HTMLDivElement>(null);
  const callRef = useRef<VoiceCall | null>(null);
  const syncRef = useRef<PlayerSync | null>(null);
  const { status, me, partner, playback } = room;
  const movie = playback?.movie ?? null;
  const partnerHereId = partner?.connected ? partner.participantId : null;
  const myId = me?.participantId ?? null;

  useEffect(() => {
    if (status === "signed-out") onLeave("signed-out");
  }, [status, onLeave]);

  // Voice
  const { onSignal, sendSignal, setMicOn } = room;
  useEffect(() => {
    const call = new VoiceCall(media.voice, media.audioContext, {
      send: sendSignal,
      onState: setVoice,
      beforeMicChange: () => syncRef.current?.expectInterruption(),
    });
    callRef.current = call;
    const stopListening = onSignal((signal) => call.handleSignal(signal));
    return () => {
      stopListening();
      call.close();
      callRef.current = null;
    };
  }, [media, onSignal, sendSignal]);

  const joinedAs = useRef(0);
  useEffect(() => {
    if (!myId || room.joinCount === 0) return;
    if (joinedAs.current !== room.joinCount) {
      joinedAs.current = room.joinCount;
      callRef.current?.joined(myId, partnerHereId);
    } else {
      callRef.current?.partnerChanged(partnerHereId);
    }
  }, [room.joinCount, myId, partnerHereId]);

  useEffect(() => {
    if (status === "joined") setMicOn(voice.micOn);
  }, [voice.micOn, room.joinCount, status, setMicOn]);

  const hintedRef = useRef(false);
  const toggleMic = useCallback(() => {
    const next = !voice.micOn;
    callRef.current
      ?.setMic(next)
      .then(() => {
        if (!next || hintedRef.current || !isAppleTouchDevice()) return;
        hintedRef.current = true;
        toast("Your microphone turns off by itself when you stop talking, so the movie keeps its full sound.");
      })
      .catch((error: unknown) => {
        showError(error instanceof Error ? error.message : "The microphone didn't open.");
      });
  }, [voice.micOn]);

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
      <EntranceCard title="See you there">
        <p className="mt-4 text-[15px] leading-6 text-white/65">
          You opened the room in another tab or on another device, so this one stepped aside.
        </p>
        <RoseButton className="mt-6" onClick={() => onLeave("left")}>
          Watch here instead
        </RoseButton>
      </EntranceCard>
    );
  }
  if (status === "full") {
    return (
      <EntranceCard title="Just for two">
        <p className="mt-4 text-[15px] leading-6 text-white/65">
          Two people are already inside. If one of them is you on another device, come in with
          exactly the same name as there.
        </p>
        <RoseButton className="mt-6" onClick={() => onLeave("left")}>
          Go back
        </RoseButton>
      </EntranceCard>
    );
  }

  const offline = status !== "joined";
  const library = (
    <Library
      libraryVersion={room.libraryVersion}
      currentMovieId={movie?.id ?? null}
      hasStorage={hasStorage}
      disabled={offline}
      upload={upload}
      onSelect={room.selectMovie}
    />
  );

  return (
    <div className="mx-auto w-full max-w-[1223px] lg:px-7 lg:py-6">
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2 px-5 py-3 lg:px-0 lg:pb-4 lg:pt-0">
        <h1 className="min-w-0 flex-1 basis-[70%] truncate font-display text-xl text-white sm:basis-0 sm:text-2xl">
          {movie?.title ?? "Movie night"}
        </h1>
        <p role="status" className="order-2 mr-auto flex items-center gap-2 text-sm text-white/75 sm:order-none sm:mr-0">
          <span
            className={cn(
              "h-2 w-2 rounded-full",
              offline ? "animate-pulse bg-amber-300" : partnerHereId ? "bg-emerald-400" : "bg-white/30",
            )}
          />
          {status === "connecting"
            ? "Opening the room…"
            : status === "reconnecting"
              ? "Reconnecting…"
              : partnerHereId
                ? `${partner!.displayName} is here`
                : partner
                  ? `${partner.displayName} stepped out`
                  : "Just you so far"}
          {partnerHereId && voice.connected ? (
            <span
              className={cn(
                "inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-xs",
                partner!.micOn ? "bg-[#e8707f]/20 text-[#ffb1ba]" : "bg-white/[0.07] text-white/60",
              )}
            >
              {partner!.micOn ? <Mic className="h-3 w-3" /> : <Phone className="h-3 w-3" />}
              {partner!.micOn ? (voice.partnerSpeaking ? "Talking" : "Mic on") : "Voice ready"}
            </span>
          ) : null}
        </p>
        <RoseButton
          quiet={!voice.micOn}
          className="order-2 h-10 px-4 sm:order-none"
          aria-pressed={voice.micOn}
          onClick={toggleMic}
        >
          {voice.micOn ? <Mic className="h-4 w-4" /> : <MicOff className="h-4 w-4" />}
          {voice.micOn ? "Mic is on" : "Talk"}
        </RoseButton>
        <button
          type="button"
          onClick={() => onLeave("left")}
          className="order-1 h-10 text-sm text-white/60 hover:text-white sm:order-none"
        >
          Leave
        </button>
      </div>

      <div
        ref={stageRef}
        className={cn(
          "bg-black",
          expanded
            ? "fixed inset-0 z-[60] flex h-[100dvh] w-screen landscape:flex-row portrait:flex-col"
            : "grid border-white/[0.07] lg:grid-cols-[minmax(0,1fr)_330px] lg:overflow-hidden lg:rounded-2xl lg:border",
          !expanded && !movie && "bg-[#110c0d]",
        )}
      >
        {movie ? (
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
        ) : (
          <div className="min-w-0 lg:min-h-[520px]">{library}</div>
        )}
        {chatOpen ? (
          <ChatPanel
            messages={room.messages}
            myName={name}
            disabled={offline}
            onSend={room.sendChat}
            className={cn(
              expanded
                ? "landscape:w-[min(330px,40vw)] portrait:flex-1"
                : "h-[min(52vh,460px)] border-white/[0.07] max-lg:border-t lg:h-0 lg:min-h-full lg:border-l",
            )}
          />
        ) : null}
      </div>

      {movie ? <div className="pt-4">{library}</div> : null}
    </div>
  );
}
