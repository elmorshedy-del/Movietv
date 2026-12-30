import { useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import {
  Captions,
  Loader2,
  Maximize,
  MessageCircle,
  Mic,
  MicOff,
  Minimize,
  Pause,
  Play,
  RotateCcw,
  RotateCw,
  Volume2,
  VolumeX,
} from "lucide-react";
import type { WatchChatMessage } from "@shared/watch/types";
import { cn } from "@/lib/utils";
import { watchApi } from "@/watch/api";
import { isAppleTouchDevice } from "@/watch/device";
import { formatTime } from "@/watch/format";
import type { MediaElements } from "@/watch/media-elements";
import { PlayerSync } from "@/watch/player-sync";
import type { WatchRoom } from "@/watch/use-watch-room";
import { RoseButton, RoundButton } from "./ui";

const HIDE_CONTROLS_MS = 3_000;
const OFFER_SKIP_MS = 8_000;
const SKIP_SECONDS = 10;
const DUCKED_VOLUME = 0.35;
const SUBTITLE_KEY = "watch-together:subtitles";

function remembered(key: string): string | null {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}

function remember(key: string, value: string): void {
  try {
    localStorage.setItem(key, value);
  } catch {
    // Only a convenience.
  }
}

function captionText(track: TextTrack): string {
  return Array.from(track.activeCues ?? [])
    .map((cue) => (cue as VTTCue).text?.replace(/<[^>]*>/g, "") ?? "")
    .join("\n");
}

interface PlayerProps {
  room: WatchRoom;
  media: MediaElements;
  micOn: boolean;
  partnerSpeaking: boolean;
  /** Handed out so the voice call can warn about sound interruptions. */
  syncRef: React.MutableRefObject<PlayerSync | null>;
  onToggleMic: () => void;
  expanded: boolean;
  onToggleExpanded: () => void;
  chatOpen: boolean;
  onToggleChat: () => void;
}

export default function Player({
  room,
  media,
  micOn,
  partnerSpeaking,
  syncRef,
  onToggleMic,
  expanded,
  onToggleExpanded,
  chatOpen,
  onToggleChat,
}: PlayerProps) {
  const { video } = media;
  const { playback } = room;
  const movie = playback?.movie ?? null;
  const epoch = playback?.timeline?.roomEpoch ?? null;
  const holderRef = useRef<HTMLDivElement>(null);
  const roomRef = useRef(room);
  roomRef.current = room;

  const [blocked, setBlocked] = useState(false);
  const [position, setPosition] = useState(0);
  const [dragging, setDragging] = useState<number | null>(null);
  const [volume, setVolume] = useState(1);
  const [controlsShown, setControlsShown] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [loadAttempt, setLoadAttempt] = useState(0);
  const [subtitle, setSubtitle] = useState(() => remembered(SUBTITLE_KEY) ?? "off");
  const [subtitleMenu, setSubtitleMenu] = useState(false);
  const [offerSkip, setOfferSkip] = useState(false);
  const hideTimer = useRef<number | undefined>(undefined);
  const appleTouch = useMemo(isAppleTouchDevice, []);

  useEffect(() => {
    holderRef.current?.append(video);
    const sync = new PlayerSync(video, {
      serverNowMs: room.serverNowMs,
      sendPlay: room.play,
      sendPause: room.pause,
      sendSeek: room.seek,
      reportReady: room.reportReady,
      onBlocked: setBlocked,
    });
    syncRef.current = sync;
    const timer = window.setInterval(() => setPosition(sync.position()), 250);
    return () => {
      window.clearInterval(timer);
      sync.destroy();
      syncRef.current = null;
      video.remove();
    };
  }, [video, syncRef, room.serverNowMs, room.play, room.pause, room.seek, room.reportReady]);

  // A fresh join means the server is waiting to hear from this player again.
  useEffect(() => {
    syncRef.current?.forgetReport();
    if (roomRef.current.playback) syncRef.current?.setPlayback(roomRef.current.playback);
  }, [room.joinCount, syncRef]);

  useEffect(() => {
    if (playback) syncRef.current?.setPlayback(playback);
  }, [playback, syncRef]);

  // Load the chosen movie. Streaming links expire, so an error asks for a new
  // one and the shared timeline puts the player back in the right place.
  const movieUrl = movie?.videoUrl;
  useEffect(() => {
    const current = roomRef.current.playback?.movie;
    if (!current || epoch === null) return;
    let cancelled = false;
    let retry: number | undefined;
    let failures = 0;
    setLoadError(null);
    syncRef.current?.mediaUnloaded();

    const load = async () => {
      try {
        const url = await watchApi.playUrl(current);
        if (cancelled) return;
        video.src = url;
        video.load();
      } catch {
        fail();
      }
    };
    const fail = () => {
      if (cancelled) return;
      failures += 1;
      syncRef.current?.mediaUnloaded();
      if (failures > 4) {
        setLoadError("The movie won't load on this device.");
        return;
      }
      retry = window.setTimeout(() => void load(), 1_000 * failures);
    };
    const loaded = () => syncRef.current?.mediaLoaded(epoch);
    const playing = () => {
      failures = 0;
    };
    video.addEventListener("loadedmetadata", loaded);
    video.addEventListener("playing", playing);
    video.addEventListener("error", fail);
    void load();
    return () => {
      cancelled = true;
      window.clearTimeout(retry);
      video.removeEventListener("loadedmetadata", loaded);
      video.removeEventListener("playing", playing);
      video.removeEventListener("error", fail);
      syncRef.current?.mediaUnloaded();
      video.removeAttribute("src");
      video.load();
    };
  }, [video, movieUrl, epoch, loadAttempt, syncRef]);

  useEffect(() => {
    // iPhones ignore this and keep to the volume buttons.
    video.volume = volume * (partnerSpeaking ? DUCKED_VOLUME : 1);
  }, [video, volume, partnerSpeaking]);

  // The choice is remembered by language, so it carries over between movies.
  const subtitles = movie?.subtitles ?? [];
  const subtitleIds = subtitles.map((track) => track.id).join();
  const [caption, setCaption] = useState("");
  useEffect(() => {
    const chosen = subtitles.find((track) => track.id === subtitle || track.label === subtitle);
    const show = (event: Event) => setCaption(captionText(event.target as TextTrack));
    let current: TextTrack | null = null;
    const apply = () => {
      current?.removeEventListener("cuechange", show);
      current = null;
      for (const track of Array.from(video.textTracks)) {
        // "hidden" still follows the movie but leaves the drawing to us, so the
        // words can move out of the way of the controls.
        track.mode = track.id === chosen?.id ? "hidden" : "disabled";
        if (track.id === chosen?.id) current = track;
      }
      current?.addEventListener("cuechange", show);
      setCaption(current ? captionText(current) : "");
    };
    apply();
    video.textTracks.addEventListener("addtrack", apply);
    return () => {
      video.textTracks.removeEventListener("addtrack", apply);
      current?.removeEventListener("cuechange", show);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [video, subtitle, subtitleIds, epoch]);

  const wantsPlaying = playback?.wantsPlaying ?? false;
  const waitingFor = playback?.waitingFor ?? [];
  const waiting = waitingFor.length > 0;
  const waitingForMe = room.me !== null && waitingFor.includes(room.me.participantId);
  const waitingForPartner =
    room.partner !== null && waitingFor.includes(room.partner.participantId);

  useEffect(() => {
    setOfferSkip(false);
    if (!waitingForPartner || waitingForMe) return;
    const timer = window.setTimeout(() => setOfferSkip(true), OFFER_SKIP_MS);
    return () => window.clearTimeout(timer);
  }, [waitingForPartner, waitingForMe]);

  function wake() {
    setControlsShown(true);
    window.clearTimeout(hideTimer.current);
    hideTimer.current = window.setTimeout(() => setControlsShown(false), HIDE_CONTROLS_MS);
  }
  useEffect(() => {
    wake();
    return () => window.clearTimeout(hideTimer.current);
  }, [wantsPlaying]);

  const duration = (movie?.durationMs ?? 0) / 1000;
  const shownPosition = Math.min(dragging ?? position, duration);
  const togglePlay = () => {
    wake();
    if (wantsPlaying) room.pause();
    else room.play();
  };
  const skip = (seconds: number) => {
    wake();
    room.seek(Math.max(0, Math.min(duration, position + seconds)));
  };

  const keysRef = useRef<(event: KeyboardEvent) => void>(() => {});
  keysRef.current = (event) => {
    const target = event.target as HTMLElement | null;
    if (!movie || event.ctrlKey || event.metaKey || event.altKey) return;
    if (target?.closest("input, textarea, select, [role=dialog], [role=menu]")) return;
    // Space already presses whichever button or link has the focus.
    if (event.key === " " && target?.closest("button, a")) return;
    const actions: Record<string, () => void> = {
      " ": togglePlay,
      k: togglePlay,
      ArrowLeft: () => skip(-SKIP_SECONDS),
      ArrowRight: () => skip(SKIP_SECONDS),
      f: onToggleExpanded,
      m: onToggleMic,
    };
    const action = actions[event.key];
    if (!action || (event.repeat && !event.key.startsWith("Arrow"))) return;
    event.preventDefault();
    action();
  };
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => keysRef.current(event);
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  const showControls = controlsShown || !wantsPlaying || waiting || subtitleMenu || dragging !== null;

  let overlay: React.ReactNode = null;
  if (loadError) {
    overlay = (
      <Notice text={loadError}>
        <RoseButton onClick={() => setLoadAttempt((attempt) => attempt + 1)}>Try again</RoseButton>
      </Notice>
    );
  } else if (blocked) {
    overlay = (
      <Notice text="Tap once so the movie can play with sound.">
        <RoseButton onClick={() => syncRef.current?.unblock()}>
          <Play className="h-4 w-4" /> Join the movie
        </RoseButton>
      </Notice>
    );
  } else if (waiting) {
    overlay = (
      <Notice
        busy
        text={waitingForMe ? "Loading the movie…" : "Waiting for the other screen…"}
      >
        {offerSkip ? (
          <RoseButton quiet onClick={room.skipWait}>
            Start anyway
          </RoseButton>
        ) : null}
      </Notice>
    );
  } else if (!wantsPlaying) {
    overlay = (
      <button
        type="button"
        aria-label="Play"
        onClick={togglePlay}
        className="rose-gradient absolute left-1/2 top-1/2 grid h-[72px] w-[72px] -translate-x-1/2 -translate-y-1/2 place-items-center rounded-full text-[#1c0a0d] shadow-2xl transition-transform duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white motion-safe:hover:scale-105 lg:h-[88px] lg:w-[88px]"
      >
        <Play className="ml-1 h-8 w-8 fill-current lg:h-10 lg:w-10" aria-hidden="true" />
      </button>
    );
  }

  return (
    <section
      aria-label="Movie"
      onPointerMove={wake}
      className={cn(
        "relative isolate min-h-0 min-w-0 select-none overflow-hidden bg-black",
        !showControls && "cursor-none",
      )}
    >
      <div ref={holderRef} className="absolute inset-0" />
      {createPortal(
        subtitles.map((track) => (
          <track
            key={track.id}
            id={track.id}
            kind="subtitles"
            src={track.url}
            srcLang={track.language}
            label={track.label}
          />
        )),
        video,
      )}

      <button
        type="button"
        tabIndex={-1}
        aria-label={showControls ? "Hide controls" : "Show controls"}
        className="absolute inset-0 cursor-[inherit]"
        onMouseDown={(event) => event.preventDefault()}
        onClick={() => {
          if (subtitleMenu) setSubtitleMenu(false);
          else if (showControls && wantsPlaying) setControlsShown(false);
          else wake();
        }}
        onDoubleClick={onToggleExpanded}
      />

      {caption ? (
        <div
          className={cn(
            "pointer-events-none absolute inset-x-0 flex justify-center px-5 text-center transition-[bottom] duration-200",
            showControls ? "bottom-24" : "bottom-4 sm:bottom-6",
          )}
        >
          <p
            dir="auto"
            className={cn(
              "whitespace-pre-line rounded-lg bg-black/60 px-3 py-1 font-medium leading-snug text-white [text-shadow:0_1px_3px_rgb(0_0_0/.9)]",
              expanded ? "text-lg sm:text-3xl" : "text-base sm:text-xl",
            )}
          >
            {caption}
          </p>
        </div>
      ) : null}

      {overlay}

      {!chatOpen ? <LatestMessage messages={room.messages} myId={room.me?.clientId} /> : null}

      <div
        className={cn(
          "absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/90 via-black/60 to-transparent px-3 pb-2 pt-12 transition-opacity duration-200 sm:px-4",
          expanded && "pb-[max(0.5rem,env(safe-area-inset-bottom))]",
          !showControls && "pointer-events-none opacity-0",
        )}
      >
        <div className="flex items-center gap-3 text-xs tabular-nums text-white/85">
          <span>{formatTime(shownPosition)}</span>
          <input
            type="range"
            min={0}
            max={Math.max(1, duration)}
            step={1}
            value={shownPosition}
            aria-label="Movie position"
            aria-valuetext={formatTime(shownPosition)}
            onChange={(event) => setDragging(Number(event.target.value))}
            onPointerUp={() => {
              if (dragging !== null) room.seek(dragging);
              setDragging(null);
            }}
            onKeyUp={() => {
              if (dragging !== null) room.seek(dragging);
              setDragging(null);
            }}
            onPointerCancel={() => setDragging(null)}
            className="h-6 min-w-0 flex-1 cursor-pointer accent-[#f47f8c]"
          />
          <span>{formatTime(duration)}</span>
        </div>

        <div className="flex items-center gap-0.5 sm:gap-1">
          <RoundButton label={wantsPlaying ? "Pause for both" : "Play for both"} onClick={togglePlay}>
            {wantsPlaying ? <Pause className="fill-current" /> : <Play className="fill-current" />}
          </RoundButton>
          <RoundButton label="Back 10 seconds" onClick={() => skip(-SKIP_SECONDS)}>
            <RotateCcw />
          </RoundButton>
          <RoundButton label="Forward 10 seconds" onClick={() => skip(SKIP_SECONDS)}>
            <RotateCw />
          </RoundButton>
          {!appleTouch ? (
            <div className="hidden items-center sm:flex">
              <RoundButton
                label={volume === 0 ? "Turn movie sound on" : "Mute movie"}
                onClick={() => setVolume((current) => (current === 0 ? 1 : 0))}
              >
                {volume === 0 ? <VolumeX /> : <Volume2 />}
              </RoundButton>
              <input
                type="range"
                min={0}
                max={1}
                step={0.05}
                value={volume}
                aria-label="Movie volume"
                onChange={(event) => setVolume(Number(event.target.value))}
                className="w-20 cursor-pointer accent-[#f47f8c]"
              />
            </div>
          ) : null}

          <div className="ml-auto flex items-center gap-0.5 sm:gap-1">
            {subtitles.length > 0 ? (
              <div className="relative">
                <RoundButton
                  label="Subtitles"
                  aria-expanded={subtitleMenu}
                  onClick={() => setSubtitleMenu((open) => !open)}
                >
                  <Captions />
                </RoundButton>
                {subtitleMenu ? (
                  <ul
                    role="menu"
                    className="absolute bottom-12 right-0 max-h-52 w-44 overflow-y-auto rounded-xl border border-white/10 bg-[#1a1213] p-1.5 shadow-2xl"
                  >
                    {[{ id: "off", label: "Off" }, ...subtitles].map((track) => {
                      const chosen =
                        track.id === "off"
                          ? !subtitles.some((s) => s.id === subtitle || s.label === subtitle)
                          : track.id === subtitle || track.label === subtitle;
                      return (
                        <li key={track.id} role="none">
                          <button
                            type="button"
                            role="menuitemradio"
                            aria-checked={chosen}
                            onClick={() => {
                              setSubtitle(track.id);
                              remember(SUBTITLE_KEY, track.id === "off" ? "off" : track.label);
                              setSubtitleMenu(false);
                            }}
                            className={cn(
                              "h-10 w-full rounded-lg px-3 text-left text-sm text-white/80 hover:bg-white/10",
                              chosen && "font-semibold text-[#f9a3ac]",
                            )}
                          >
                            {track.label}
                          </button>
                        </li>
                      );
                    })}
                  </ul>
                ) : null}
              </div>
            ) : null}
            <RoundButton
              label={micOn ? "Turn microphone off" : "Turn microphone on"}
              active={micOn}
              aria-pressed={micOn}
              onClick={onToggleMic}
            >
              {micOn ? <Mic /> : <MicOff />}
            </RoundButton>
            {expanded ? (
              <RoundButton label={chatOpen ? "Hide chat" : "Show chat"} onClick={onToggleChat}>
                <MessageCircle className={cn(chatOpen && "fill-current")} />
              </RoundButton>
            ) : null}
            <RoundButton label={expanded ? "Smaller" : "Full screen"} onClick={onToggleExpanded}>
              {expanded ? <Minimize /> : <Maximize />}
            </RoundButton>
          </div>
        </div>
      </div>
    </section>
  );
}

function Notice({
  text,
  busy = false,
  children,
}: {
  text: string;
  busy?: boolean;
  children?: React.ReactNode;
}) {
  return (
    <div
      role="status"
      className="absolute inset-0 grid place-items-center bg-black/45 px-6 pb-16 text-center"
    >
      <div className="flex flex-col items-center gap-3">
        {busy ? <Loader2 className="h-7 w-7 animate-spin text-[#f9a3ac]" /> : null}
        <p className="text-[15px] font-medium text-white">{text}</p>
        {children}
      </div>
    </div>
  );
}

/** With the chat hidden, a new line still floats by over the movie. */
function LatestMessage({
  messages,
  myId,
}: {
  messages: WatchChatMessage[];
  myId: string | undefined;
}) {
  const [shown, setShown] = useState<WatchChatMessage | null>(null);
  const latest = messages[messages.length - 1];
  const seen = useRef(latest?.id);

  useEffect(() => {
    if (!latest || latest.id === seen.current) return;
    seen.current = latest.id;
    if (latest.authorId === myId) {
      setShown(null);
      return;
    }
    setShown(latest);
    const timer = window.setTimeout(() => setShown(null), 6_000);
    return () => window.clearTimeout(timer);
  }, [latest, myId]);

  if (!shown) return null;
  return (
    <div className="pointer-events-none absolute left-4 top-4 max-w-[70%] rounded-2xl rounded-bl-md bg-black/75 px-4 py-2 text-[15px] text-white shadow-lg">
      <span dir="auto">{shown.text}</span>
    </div>
  );
}
