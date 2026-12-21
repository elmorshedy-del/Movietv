import type { WatchClockAckPayload } from "@shared/watch/events";

export const MAX_SAMPLES = 32;
export const LOW_RTT_SAMPLE_COUNT = 5;
export const MAX_SAMPLE_AGE_MS = 60_000;
export const MAX_OFFSET_SLEW_MS_PER_SECOND = 1;
/** Beyond this the device clock itself was changed, so creeping is pointless. */
const STEP_THRESHOLD_MS = 500;

export interface ClockExchange extends WatchClockAckPayload {
  t3ClientReceiveMs: number;
}

interface ClockSample {
  roundTripMs: number;
  offsetMs: number;
  atClientMs: number;
}

function median(values: number[]): number {
  const sorted = [...values].sort((a, b) => a - b);
  const middle = Math.floor(sorted.length / 2);
  return sorted.length % 2 ? sorted[middle]! : (sorted[middle - 1]! + sorted[middle]!) / 2;
}

/**
 * Works out what time it is on the server, so both browsers can agree on
 * exactly where the movie should be. Same idea as NTP: the quickest round
 * trips are the most trustworthy, and small corrections are applied gradually.
 */
export class ClockEstimator {
  private samples: ClockSample[] = [];
  private offsetMs: number | null = null;
  private updatedAtMs = 0;

  addExchange(exchange: ClockExchange): boolean {
    const { t0ClientMs, t1ServerReceiveMs, t2ServerSendMs, t3ClientReceiveMs } = exchange;
    const times = [t0ClientMs, t1ServerReceiveMs, t2ServerSendMs, t3ClientReceiveMs];
    if (!times.every(Number.isFinite)) return false;
    if (t2ServerSendMs < t1ServerReceiveMs || t3ClientReceiveMs < t0ClientMs) return false;

    const roundTripMs = t3ClientReceiveMs - t0ClientMs - (t2ServerSendMs - t1ServerReceiveMs);
    if (roundTripMs < 0) return false;

    this.samples = [
      ...this.samples,
      {
        roundTripMs,
        offsetMs: (t1ServerReceiveMs - t0ClientMs + (t2ServerSendMs - t3ClientReceiveMs)) / 2,
        atClientMs: t3ClientReceiveMs,
      },
    ].slice(-MAX_SAMPLES);
    this.moveTowardsTarget(t3ClientReceiveMs);
    return true;
  }

  private targetOffset(clientNowMs: number): number | null {
    const best = this.samples
      .filter((sample) => clientNowMs - sample.atClientMs <= MAX_SAMPLE_AGE_MS)
      .sort((a, b) => a.roundTripMs - b.roundTripMs)
      .slice(0, LOW_RTT_SAMPLE_COUNT);
    return best.length ? median(best.map((sample) => sample.offsetMs)) : null;
  }

  private moveTowardsTarget(clientNowMs: number): void {
    const target = this.targetOffset(clientNowMs);
    if (target === null) return;
    const elapsedMs = Math.max(0, clientNowMs - this.updatedAtMs);
    this.updatedAtMs = clientNowMs;

    // The first few samples may be poor; settle quickly until there are enough.
    const settling = this.samples.length <= LOW_RTT_SAMPLE_COUNT;
    if (
      this.offsetMs === null ||
      settling ||
      Math.abs(target - this.offsetMs) > STEP_THRESHOLD_MS
    ) {
      this.offsetMs = target;
      return;
    }
    const limit = (elapsedMs / 1000) * MAX_OFFSET_SLEW_MS_PER_SECOND;
    this.offsetMs += Math.max(-limit, Math.min(limit, target - this.offsetMs));
  }

  serverNowMs(clientNowMs: number): number {
    return clientNowMs + (this.offsetMs ?? 0);
  }

  get diagnostics() {
    return {
      offsetMs: this.offsetMs,
      sampleCount: this.samples.length,
      bestRoundTripMs: this.samples.length
        ? Math.min(...this.samples.map((sample) => sample.roundTripMs))
        : null,
    };
  }
}
