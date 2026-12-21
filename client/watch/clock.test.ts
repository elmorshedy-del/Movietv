import { describe, expect, it } from "vitest";
import { ClockEstimator, MAX_SAMPLES } from "./clock";

/** One exchange with a server whose clock is `offset` ahead of ours. */
function exchange(sentAt: number, offset: number, out: number, back: number) {
  const received = sentAt + out + offset;
  return {
    t0ClientMs: sentAt,
    t1ServerReceiveMs: received,
    t2ServerSendMs: received,
    t3ClientReceiveMs: sentAt + out + back,
  };
}

describe("ClockEstimator", () => {
  it("learns the offset from one round-trip", () => {
    const clock = new ClockEstimator();
    expect(clock.addExchange(exchange(1_000, 5_000, 40, 40))).toBe(true);
    expect(clock.serverNowMs(2_000)).toBe(7_000);
    expect(clock.diagnostics.bestRoundTripMs).toBe(80);
  });

  it("trusts the lowest RTT samples over slow, lopsided ones", () => {
    const clock = new ClockEstimator();
    for (let i = 0; i < 5; i += 1) clock.addExchange(exchange(i * 100, 200, 10, 10));
    for (let i = 5; i < 10; i += 1) clock.addExchange(exchange(i * 100, 200, 900, 10));
    expect(clock.serverNowMs(0)).toBeCloseTo(200);
  });

  it("applies later offset changes as a slow slew, not a step", () => {
    const clock = new ClockEstimator();
    for (let i = 0; i < 6; i += 1) clock.addExchange(exchange(i * 100, 0, 20, 20));
    for (let i = 0; i < 6; i += 1) clock.addExchange(exchange(100_000 + i, 100, 5, 5));
    const after = clock.serverNowMs(0);
    expect(after).toBeGreaterThan(0);
    expect(after).toBeLessThanOrEqual(100);
    clock.addExchange(exchange(101_000, 100, 5, 5));
    expect(clock.serverNowMs(0) - after).toBeLessThanOrEqual(1.01);
  });

  it(`forgets samples past 60 seconds and keeps at most ${MAX_SAMPLES} (32)`, () => {
    const clock = new ClockEstimator();
    for (let i = 0; i < 50; i += 1) clock.addExchange(exchange(i, 0, 5, 5));
    expect(clock.diagnostics.sampleCount).toBe(32);
  });

  it("rejects impossible exchanges", () => {
    const clock = new ClockEstimator();
    const good = exchange(1_000, 0, 10, 10);
    expect(clock.addExchange({ ...good, t0ClientMs: Number.NaN })).toBe(false);
    expect(clock.addExchange({ ...good, t2ServerSendMs: good.t1ServerReceiveMs - 1 })).toBe(false);
    expect(clock.addExchange({ ...good, t3ClientReceiveMs: 999 })).toBe(false);
    expect(clock.addExchange({ ...good, t2ServerSendMs: good.t1ServerReceiveMs + 500 })).toBe(false);
    expect(clock.diagnostics.sampleCount).toBe(0);
  });
});
