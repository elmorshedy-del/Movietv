import { useCallback, useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { isAppleTouchDevice } from "./device";
import { createMediaElements, releaseMediaElements, type MediaElements } from "./media-elements";
import type { PlayerSync } from "./player-sync";
import type { WatchRoom } from "./use-watch-room";
import { VoiceCall, type VoiceState } from "./voice-call";

const NO_VOICE: VoiceState = { connected: false, micOn: false, partnerSpeaking: false };

export interface Sound {
  /** The movie's player and their voice; null until the first tap. */
  media: MediaElements | null;
  voice: VoiceState;
  /** Must be called directly from a tap. Does nothing the second time. */
  turnOn: () => void;
  toggleMic: () => void;
  syncRef: React.MutableRefObject<PlayerSync | null>;
}

/** Everything that can be heard: the movie and the two voices. */
export function useSound(room: WatchRoom, onError: (message: string) => void): Sound {
  const [media, setMedia] = useState<MediaElements | null>(null);
  const [voice, setVoice] = useState<VoiceState>(NO_VOICE);
  const callRef = useRef<VoiceCall | null>(null);
  const mediaRef = useRef<MediaElements | null>(null);
  const syncRef = useRef<PlayerSync | null>(null);
  const { status, joinCount, onSignal, sendSignal, setMicOn } = room;
  const myId = room.me?.participantId ?? null;
  const partnerHereId = room.partner?.connected ? room.partner.participantId : null;

  const turnOn = useCallback(() => {
    if (mediaRef.current) return;
    const created = createMediaElements();
    mediaRef.current = created;
    callRef.current = new VoiceCall(created.voice, created.audioContext, {
      send: sendSignal,
      onState: setVoice,
      beforeMicChange: () => syncRef.current?.expectInterruption(),
    });
    setMedia(created);
  }, [sendSignal]);

  useEffect(
    () => () => {
      callRef.current?.close();
      callRef.current = null;
      if (mediaRef.current) releaseMediaElements(mediaRef.current);
      mediaRef.current = null;
    },
    [],
  );

  useEffect(() => onSignal((signal) => callRef.current?.handleSignal(signal)), [onSignal]);

  // The call starts afresh on every (re)join, and with the tap that allows sound.
  const joinedAs = useRef(0);
  useEffect(() => {
    if (!media || !myId || joinCount === 0) return;
    if (joinedAs.current !== joinCount) {
      joinedAs.current = joinCount;
      callRef.current?.joined(myId, partnerHereId);
    } else {
      callRef.current?.partnerChanged(partnerHereId);
    }
  }, [media, joinCount, myId, partnerHereId]);

  useEffect(() => {
    if (status === "joined") setMicOn(voice.micOn);
  }, [voice.micOn, joinCount, status, setMicOn]);

  const hintedRef = useRef(false);
  const toggleMic = useCallback(() => {
    turnOn();
    const next = !voice.micOn;
    callRef.current
      ?.setMic(next)
      .then(() => {
        if (!next || hintedRef.current || !isAppleTouchDevice()) return;
        hintedRef.current = true;
        toast("Your microphone turns off by itself when you stop talking, so the movie keeps its full sound.");
      })
      .catch((error: unknown) => {
        onError(error instanceof Error ? error.message : "The microphone didn't open.");
      });
  }, [voice.micOn, turnOn, onError]);

  return { media, voice, turnOn, toggleMic, syncRef };
}
