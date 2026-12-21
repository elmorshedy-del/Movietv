/**
 * Adapted from WatchParty (src/utils/webrtcPeer.ts), reduced to one audio line
 * between two people.
 * Copyright (c) 2020 Howard Chung. MIT License, see THIRD_PARTY_NOTICES.md.
 */
export interface VoiceSignal {
  ice?: RTCIceCandidateInit;
  sdp?: RTCSessionDescriptionInit;
}

export interface VoicePeerOptions {
  iceServers: RTCIceServer[];
  /** Exactly one side makes offers, so the two can never collide. */
  isCaller: boolean;
  sendSignal: (signal: VoiceSignal) => void;
  onStream: (stream: MediaStream) => void;
  onConnected: (connected: boolean) => void;
  onFailed: () => void;
}

export class VoicePeer {
  private readonly pc: RTCPeerConnection;
  private pendingIce: RTCIceCandidateInit[] = [];
  private queue: Promise<void> = Promise.resolve();
  private closed = false;
  private restarted = false;
  private track: MediaStreamTrack | null = null;

  constructor(private readonly options: VoicePeerOptions) {
    this.pc = new RTCPeerConnection({ iceServers: options.iceServers });

    this.pc.onicecandidate = ({ candidate }) => {
      if (!this.closed && candidate) options.sendSignal({ ice: candidate.toJSON() });
    };
    this.pc.ontrack = ({ track, streams }) => {
      options.onStream(streams[0] ?? new MediaStream([track]));
    };
    this.pc.onconnectionstatechange = () => {
      if (this.closed) return;
      const state = this.pc.connectionState;
      if (state === "connected") this.restarted = false;
      options.onConnected(state === "connected");
      if (state !== "failed") return;
      if (options.isCaller && !this.restarted) {
        this.restarted = true;
        this.enqueue(() => this.offer(true));
      } else {
        options.onFailed();
      }
    };

    if (options.isCaller) {
      // One two-way line is agreed up front. Turning a microphone on or off
      // later only swaps what is sent on it, so it never needs renegotiating.
      this.pc.addTransceiver("audio", { direction: "sendrecv" });
      this.enqueue(() => this.offer(false));
    }
  }

  private enqueue(task: () => Promise<void>): void {
    this.queue = this.queue
      .then(() => (this.closed ? undefined : task()))
      .catch((error: unknown) => {
        console.warn("Watch Together voice handshake problem", error);
      });
  }

  private async offer(iceRestart: boolean): Promise<void> {
    if (this.pc.signalingState !== "stable") return;
    await this.pc.setLocalDescription(await this.pc.createOffer({ iceRestart }));
    this.sendDescription();
  }

  private sendDescription(): void {
    const description = this.pc.localDescription;
    if (!this.closed && description) {
      this.options.sendSignal({ sdp: { type: description.type, sdp: description.sdp } });
    }
  }

  private async attachTrack(): Promise<void> {
    await this.pc.getTransceivers()[0]?.sender.replaceTrack(this.track);
  }

  /** Starts sending this microphone, or silence when null. */
  setTrack(track: MediaStreamTrack | null): void {
    this.track = track;
    this.enqueue(() => this.attachTrack());
  }

  handleSignal({ ice, sdp }: VoiceSignal): void {
    this.enqueue(async () => {
      if (ice) {
        if (this.pc.remoteDescription) {
          await this.pc.addIceCandidate(ice);
        } else {
          this.pendingIce.push(ice);
        }
        return;
      }
      if (sdp?.type === "offer") {
        await this.pc.setRemoteDescription(sdp);
        await this.flushIce();
        const line = this.pc.getTransceivers()[0];
        if (line) line.direction = "sendrecv";
        await this.attachTrack();
        await this.pc.setLocalDescription(await this.pc.createAnswer());
        this.sendDescription();
      } else if (sdp?.type === "answer" && this.pc.signalingState === "have-local-offer") {
        await this.pc.setRemoteDescription(sdp);
        await this.flushIce();
        await this.attachTrack();
      }
    });
  }

  private async flushIce(): Promise<void> {
    const waiting = this.pendingIce;
    this.pendingIce = [];
    for (const candidate of waiting) await this.pc.addIceCandidate(candidate);
  }

  close(): void {
    this.closed = true;
    this.pc.close();
  }
}
