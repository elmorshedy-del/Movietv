import type { WatchSignalPayload } from "@shared/watch/events";
import { watchApi } from "./api";
import { isAppleTouchDevice } from "./device";
import { VoicePeer, type VoiceSignal } from "./voice-peer";

/** Sent by whoever arrives, asking the other side to place the call. */
const RING = "ring";
/** Below this the microphone is only hearing the room. */
const SPEAKING_LEVEL = 0.02;
const IPHONE_SILENCE_MS = 10_000;

export interface VoiceState {
  connected: boolean;
  micOn: boolean;
  partnerSpeaking: boolean;
}

interface VoiceCallHooks {
  send: (signal: Omit<WatchSignalPayload, "roomId">) => void;
  onState: (state: VoiceState) => void;
  /** The phone is about to switch its sound mode, which can pause the movie. */
  beforeMicChange: () => void;
}

function setAudioSession(type: "playback" | "play-and-record"): void {
  const session = (navigator as Navigator & { audioSession?: { type: string } }).audioSession;
  if (session) session.type = type;
}

/** Measures how loud a stream is, without changing what is heard. */
class LevelMeter {
  private readonly source: MediaStreamAudioSourceNode;
  private readonly analyser: AnalyserNode;
  private readonly samples: Float32Array<ArrayBuffer>;

  constructor(context: AudioContext, stream: MediaStream) {
    this.source = context.createMediaStreamSource(stream);
    this.analyser = context.createAnalyser();
    this.analyser.fftSize = 1024;
    this.samples = new Float32Array(this.analyser.fftSize);
    this.source.connect(this.analyser);
  }

  isSpeaking(): boolean {
    this.analyser.getFloatTimeDomainData(this.samples);
    let sum = 0;
    for (const sample of this.samples) sum += sample * sample;
    return Math.sqrt(sum / this.samples.length) > SPEAKING_LEVEL;
  }

  stop(): void {
    this.source.disconnect();
  }
}

/**
 * Voice between the two of them. Listening needs no permission; the microphone
 * is only opened while switched on, and fully released when switched off,
 * because an open microphone makes iPhones play the movie quieter and duller.
 */
export class VoiceCall {
  private peer: VoicePeer | null = null;
  private callId: string | null = null;
  private partnerId: string | null = null;
  private myId: string | null = null;
  private mic: MediaStream | null = null;
  private micRequest = 0;
  private partnerMeter: LevelMeter | null = null;
  private micMeter: LevelMeter | null = null;
  private lastSpokeMs = 0;
  private partnerSpokeMs = 0;
  private retry: number | undefined;
  private closed = false;
  private state: VoiceState = { connected: false, micOn: false, partnerSpeaking: false };
  private readonly meterTimer: number;

  constructor(
    private readonly audio: HTMLAudioElement,
    private readonly context: AudioContext | null,
    private readonly hooks: VoiceCallHooks,
  ) {
    setAudioSession("playback");
    this.meterTimer = window.setInterval(this.checkLevels, 150);
  }

  private update(change: Partial<VoiceState>): void {
    const next = { ...this.state, ...change };
    if (
      next.connected === this.state.connected &&
      next.micOn === this.state.micOn &&
      next.partnerSpeaking === this.state.partnerSpeaking
    ) {
      return;
    }
    this.state = next;
    if (!this.closed) this.hooks.onState(next);
  }

  /** Call after joining the room, once it is known who else is there. */
  joined(myId: string, partnerId: string | null): void {
    this.hangUp();
    this.myId = myId;
    this.partnerId = partnerId;
    if (partnerId) this.begin();
  }

  partnerChanged(partnerId: string | null): void {
    if (this.partnerId === partnerId) return;
    this.partnerId = partnerId;
    if (!partnerId) this.hangUp();
  }

  private isCaller(): boolean {
    return this.myId !== null && this.partnerId !== null && this.myId < this.partnerId;
  }

  private begin(): void {
    if (this.isCaller()) void this.connect(crypto.randomUUID(), true);
    else this.hooks.send({ callId: RING });
  }

  private hangUp(): void {
    window.clearTimeout(this.retry);
    this.peer?.close();
    this.peer = null;
    this.callId = null;
    this.partnerMeter?.stop();
    this.partnerMeter = null;
    this.audio.srcObject = null;
    this.update({ connected: false, partnerSpeaking: false });
  }

  private async connect(callId: string, isCaller: boolean): Promise<VoicePeer | null> {
    this.hangUp();
    this.callId = callId;
    const early: VoiceSignal[] = [];
    this.earlySignals = early;
    const iceServers = await watchApi.iceServers().catch((): RTCIceServer[] => []);
    if (this.closed || this.callId !== callId) return null;

    const peer = new VoicePeer({
      iceServers,
      isCaller,
      sendSignal: (signal) => this.hooks.send({ callId, ...signal }),
      onStream: (stream) => {
        this.audio.srcObject = stream;
        this.audio.play().catch(() => {});
        this.partnerMeter?.stop();
        this.partnerMeter = this.context && new LevelMeter(this.context, stream);
      },
      onConnected: (connected) => this.update({ connected }),
      onFailed: () => {
        if (this.callId !== callId) return;
        this.retry = window.setTimeout(() => {
          if (this.partnerId) this.begin();
        }, 3_000);
      },
    });
    this.peer = peer;
    peer.setTrack(this.mic?.getAudioTracks()[0] ?? null);
    for (const signal of early) peer.handleSignal(signal);
    return peer;
  }

  /** Handshake messages that arrive while the call is still being set up. */
  private earlySignals: VoiceSignal[] = [];

  handleSignal(payload: WatchSignalPayload): void {
    if (payload.callId === RING) {
      if (this.isCaller()) void this.connect(crypto.randomUUID(), true);
      return;
    }
    const signal: VoiceSignal = {
      ice: payload.ice as RTCIceCandidateInit | undefined,
      sdp: payload.sdp as RTCSessionDescriptionInit | undefined,
    };
    if (payload.callId !== this.callId) {
      // Only an offer opens a call; anything else belongs to an old one.
      if (signal.sdp?.type !== "offer") return;
      void this.connect(payload.callId, false);
    }
    if (this.peer) this.peer.handleSignal(signal);
    else this.earlySignals.push(signal);
  }

  async setMic(on: boolean): Promise<void> {
    const request = ++this.micRequest;
    if (!on) {
      this.releaseMic();
      return;
    }
    if (this.mic) return;
    if (!navigator.mediaDevices?.getUserMedia) {
      throw new Error("This browser can't use the microphone here.");
    }
    this.hooks.beforeMicChange();
    setAudioSession("play-and-record");
    let stream: MediaStream;
    try {
      stream = await navigator.mediaDevices.getUserMedia({
        audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true },
      });
    } catch (error) {
      setAudioSession("playback");
      const name = (error as { name?: string } | null)?.name;
      throw new Error(
        name === "NotAllowedError"
          ? "The microphone is blocked. Allow it for this site in your browser's settings."
          : "No microphone could be opened.",
      );
    }
    if (this.closed || request !== this.micRequest) {
      for (const track of stream.getTracks()) track.stop();
      return;
    }
    this.mic = stream;
    const track = stream.getAudioTracks()[0] ?? null;
    // Unplugged headset, or a phone call took the microphone away.
    track?.addEventListener("ended", () => {
      if (this.mic === stream) this.releaseMic();
    });
    this.micMeter = this.context && new LevelMeter(this.context, stream);
    this.lastSpokeMs = Date.now();
    this.peer?.setTrack(track);
    this.update({ micOn: true });
  }

  private releaseMic(): void {
    if (!this.mic) return;
    this.hooks.beforeMicChange();
    for (const track of this.mic.getTracks()) track.stop();
    this.mic = null;
    this.micMeter?.stop();
    this.micMeter = null;
    this.peer?.setTrack(null);
    setAudioSession("playback");
    this.update({ micOn: false });
  }

  private readonly checkLevels = (): void => {
    const now = Date.now();
    if (this.partnerMeter?.isSpeaking()) this.partnerSpokeMs = now;
    // Held briefly so the movie doesn't pump up and down between words.
    this.update({ partnerSpeaking: now - this.partnerSpokeMs < 900 });

    if (!this.micMeter) return;
    if (this.micMeter.isSpeaking()) this.lastSpokeMs = now;
    if (isAppleTouchDevice() && now - this.lastSpokeMs > IPHONE_SILENCE_MS) {
      this.releaseMic();
    }
  };

  close(): void {
    this.hangUp();
    this.releaseMic();
    this.closed = true;
    window.clearInterval(this.meterTimer);
  }
}
