import { projectTimeline } from "@shared/watch/timeline";
import type { WatchPlaybackState } from "@shared/watch/types";
import { isAppleTouchDevice } from "./device";
import { correctDrift } from "./sync";

const TICK_MS = 250;
/** Brief hiccups are ignored; only a real stall makes the other person wait. */
const STALL_REPORT_MS = 800;
const COMFORTABLE_BUFFER_SECONDS = 3;
const JUMP_COOLDOWN_MS = 2_500;
/** iPhones load nothing until asked to play, so ask once if loading is stuck. */
const PRIME_AFTER_MS = 1_200;

export interface PlayerSyncHooks {
  serverNowMs: () => number;
  sendPlay: () => void;
  sendPause: () => void;
  sendSeek: (seconds: number) => void;
  reportReady: (roomEpoch: number, ready: boolean) => void;
  /** The browser refused to start sound until the person taps the screen. */
  onBlocked: (blocked: boolean) => void;
}

/**
 * Keeps one <video> element faithful to the shared timeline. The timeline is
 * the only authority: buttons send requests to the server and this class
 * carries out whatever the server decided, for both people alike.
 */
export class PlayerSync {
  private playback: WatchPlaybackState | null = null;
  private loadedEpoch: number | null = null;
  private reportedReady: boolean | null = null;
  private unreadySinceMs: number | null = null;
  private lastJumpMs = 0;
  private nudging = false;
  private blocked = false;
  private primedAtSeq: string | null = null;
  private priming = false;
  private ignorePauseUntilMs = 0;
  /** Which of the video's own play/pause events were caused by this class. */
  private wePlayed = false;
  private wePaused = true;
  private readonly timer: number;
  private readonly startNudgeSeconds = isAppleTouchDevice() ? 0.3 : 0.12;

  constructor(
    private readonly video: HTMLVideoElement,
    private readonly hooks: PlayerSyncHooks,
  ) {
    video.addEventListener("pause", this.onPause);
    video.addEventListener("play", this.onPlay);
    video.addEventListener("ended", this.onEnded);
    video.addEventListener("seeked", this.onSeeked);
    video.addEventListener("canplay", this.tick);
    video.addEventListener("waiting", this.tick);
    this.timer = window.setInterval(this.tick, TICK_MS);
  }

  destroy(): void {
    window.clearInterval(this.timer);
    this.video.removeEventListener("pause", this.onPause);
    this.video.removeEventListener("play", this.onPlay);
    this.video.removeEventListener("ended", this.onEnded);
    this.video.removeEventListener("seeked", this.onSeeked);
    this.video.removeEventListener("canplay", this.tick);
    this.video.removeEventListener("waiting", this.tick);
    this.pause();
  }

  setPlayback(playback: WatchPlaybackState): void {
    if (playback.timeline?.roomEpoch !== this.playback?.timeline?.roomEpoch) {
      this.reportedReady = null;
      this.unreadySinceMs = null;
      this.primedAtSeq = null;
      if (playback.timeline?.roomEpoch !== this.loadedEpoch) this.loadedEpoch = null;
    }
    this.playback = playback;
    this.tick();
  }

  /** After reconnecting, the server no longer knows whether we are ready. */
  forgetReport(): void {
    this.reportedReady = null;
  }

  /** Call once the element holds the movie that belongs to `roomEpoch`. */
  mediaLoaded(roomEpoch: number): void {
    this.loadedEpoch = roomEpoch;
    this.tick();
  }

  mediaUnloaded(): void {
    this.loadedEpoch = null;
    this.wePlayed = false;
    this.wePaused = true;
  }

  /** Turning the microphone on or off can make a phone pause the movie. */
  expectInterruption(): void {
    this.ignorePauseUntilMs = Date.now() + 3_000;
  }

  /** Called from a real tap, which is what the browser was waiting for. */
  unblock(): void {
    this.setBlocked(false);
    this.play();
    this.tick();
  }

  /** Where the movie should be right now, for the seek bar. */
  position(): number {
    const { video, playback } = this;
    if (this.isLoaded() && !video.seeking) return video.currentTime;
    if (!playback?.movie || !playback.timeline) return 0;
    return this.expected();
  }

  private isLoaded(): boolean {
    return (
      this.loadedEpoch !== null &&
      this.loadedEpoch === this.playback?.timeline?.roomEpoch &&
      this.video.readyState >= 1
    );
  }

  private expected(): number {
    const { movie, timeline } = this.playback!;
    const duration = Number.isFinite(this.video.duration)
      ? this.video.duration
      : movie!.durationMs / 1000;
    return projectTimeline(timeline!, this.hooks.serverNowMs(), duration);
  }

  private bufferedAhead(): number {
    const { buffered, currentTime } = this.video;
    for (let i = 0; i < buffered.length; i += 1) {
      if (buffered.start(i) <= currentTime + 0.1 && buffered.end(i) > currentTime) {
        return buffered.end(i) - currentTime;
      }
    }
    return 0;
  }

  private canPlayNow(): boolean {
    const { video } = this;
    if (!this.isLoaded() || this.blocked || video.seeking) return false;
    if (video.ended) return true;
    if (video.readyState < 3) return false;
    // Once playing, only an actual stall counts; before that, build a cushion.
    return (
      this.reportedReady === true ||
      video.readyState === 4 ||
      this.bufferedAhead() >= COMFORTABLE_BUFFER_SECONDS
    );
  }

  private readonly tick = (): void => {
    if (this.playback?.timeline && this.isLoaded() && !this.priming) this.follow();
    this.reportIfChanged();
  };

  private follow(): void {
    const { video } = this;
    const timeline = this.playback!.timeline!;
    const expected = this.expected();
    const drift = video.currentTime - expected;

    if (!timeline.isPlaying) {
      if (!video.paused) this.pause();
      this.setRate(1);
      if (!video.seeking && Math.abs(drift) > 0.25) video.currentTime = expected;
      this.primeIfStuck();
      return;
    }

    if (expected >= video.duration - 0.05) return;
    const starting = this.hooks.serverNowMs() < timeline.stampedAtServerMs;
    if (video.paused) {
      if (Math.abs(drift) > 0.5 && !video.seeking) this.jump(expected);
      if (!starting) this.play();
      return;
    }
    if (starting || video.seeking || video.readyState < 3) return;

    const correction = correctDrift(drift, this.nudging, this.startNudgeSeconds);
    this.nudging = correction.kind === "nudge";
    this.setRate(correction.rate);
    if (correction.kind === "jump" && Date.now() - this.lastJumpMs > JUMP_COOLDOWN_MS) {
      this.jump(expected);
    }
  }

  private jump(seconds: number): void {
    this.lastJumpMs = Date.now();
    this.video.currentTime = seconds;
  }

  private setRate(rate: number): void {
    if (Math.abs(this.video.playbackRate - rate) > 0.005) this.video.playbackRate = rate;
  }

  private play(): void {
    if (this.blocked) return;
    this.wePlayed = true;
    this.wePaused = false;
    this.video.play().catch((error: unknown) => {
      if ((error as { name?: string } | null)?.name === "NotAllowedError") {
        this.setBlocked(true);
      }
    });
  }

  private pause(): void {
    this.wePaused = true;
    this.wePlayed = false;
    this.video.pause();
  }

  private setBlocked(blocked: boolean): void {
    if (this.blocked === blocked) return;
    this.blocked = blocked;
    this.hooks.onBlocked(blocked);
  }

  private primeIfStuck(): void {
    const { video } = this;
    const timeline = this.playback!.timeline!;
    const attempt = `${timeline.roomEpoch}:${timeline.seq}`;
    if (
      !this.playback!.wantsPlaying ||
      video.readyState >= 3 ||
      video.seeking ||
      this.primedAtSeq === attempt ||
      this.unreadySinceMs === null ||
      Date.now() - this.unreadySinceMs < PRIME_AFTER_MS
    ) {
      return;
    }
    this.primedAtSeq = attempt;
    this.priming = true;
    const wasMuted = video.muted;
    video.muted = true;
    this.wePlayed = true;
    this.wePaused = false;
    video
      .play()
      .catch(() => {})
      .finally(() => {
        this.pause();
        video.muted = wasMuted;
        this.priming = false;
        this.tick();
      });
  }

  private reportIfChanged(): void {
    const epoch = this.playback?.timeline?.roomEpoch;
    if (epoch === undefined) return;
    if (this.canPlayNow()) {
      this.unreadySinceMs = null;
      this.report(epoch, true);
      return;
    }
    this.unreadySinceMs ??= Date.now();
    if (Date.now() - this.unreadySinceMs >= STALL_REPORT_MS) this.report(epoch, false);
  }

  private report(epoch: number, ready: boolean): void {
    if (this.reportedReady === ready) return;
    this.reportedReady = ready;
    this.hooks.reportReady(epoch, ready);
  }

  /** Paused from outside our buttons: headphones, a call, the lock screen. */
  private readonly onPause = (): void => {
    if (this.wePaused || !this.isLoaded() || this.video.ended) return;
    if (!this.playback?.timeline?.isPlaying) return;
    if (Date.now() < this.ignorePauseUntilMs) return;
    // Some browsers pause silent videos in hidden tabs to save power.
    if (document.hidden && (this.video.muted || this.video.volume === 0)) return;
    this.hooks.sendPause();
  };

  private readonly onPlay = (): void => {
    if (this.wePlayed || !this.isLoaded()) return;
    if (!this.playback?.wantsPlaying) this.hooks.sendPlay();
  };

  private readonly onEnded = (): void => {
    if (this.isLoaded() && this.playback?.wantsPlaying) this.hooks.sendPause();
  };

  /** Dragging the bar inside the phone's own fullscreen player. */
  private readonly onSeeked = (): void => {
    const native = this.video as HTMLVideoElement & {
      webkitDisplayingFullscreen?: boolean;
    };
    if (!native.webkitDisplayingFullscreen || !this.isLoaded()) return;
    if (Date.now() - this.lastJumpMs < 1_000) return;
    if (Math.abs(this.video.currentTime - this.expected()) > 2) {
      this.hooks.sendSeek(this.video.currentTime);
    }
  };
}
