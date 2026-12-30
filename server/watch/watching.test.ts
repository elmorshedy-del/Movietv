import { describe, expect, it } from "vitest";
import type { WatchMovie } from "@shared/watch/media";
import { InMemoryWatchRoomStore } from "./in-memory-room-store";
import { RoomService, toPlaybackState } from "./room-service";

function movie(id = "movie-1"): WatchMovie {
  return {
    id,
    title: id,
    videoUrl: `/play/${id}`,
    durationMs: 100_000,
    subtitles: [],
    fingerprint: { assetId: id, assetVersion: "v1", expectedDurationMs: 100_000 },
  };
}

async function couple() {
  const clock = { now: 1_000_000 };
  const service = new RoomService(new InMemoryWatchRoomStore(() => clock.now), {
    nowMs: () => clock.now,
  });
  const { roomId } = await service.createRoom(movie());
  await service.joinParticipant(roomId, { clientId: "a" });
  await service.joinParticipant(roomId, { clientId: "b" });
  let commands = 0;
  const intent = (type: "play" | "pause", roomEpoch = 1) =>
    service.applyIntent({ type, roomId, roomEpoch, cmdId: `cmd-${++commands}` });
  const seek = (targetSeconds: number, roomEpoch = 1) =>
    service.applyIntent({
      type: "seek",
      roomId,
      roomEpoch,
      targetSeconds,
      cmdId: `cmd-${++commands}`,
    });
  const bothReady = async (roomEpoch = 1) => {
    await service.setMediaReady(roomId, "a", roomEpoch, true);
    await service.setMediaReady(roomId, "b", roomEpoch, true);
  };
  const place = async () =>
    (await service.getDurableState(roomId)).progress[
      (await service.getRoom(roomId)).movie!.id
    ];
  return { service, clock, roomId, intent, seek, bothReady, place };
}

describe("watching together", () => {
  it("waits for both people before starting", async () => {
    const { service, roomId, intent } = await couple();
    const asked = await intent("play");
    expect(asked?.timeline?.isPlaying).toBe(false);
    expect(toPlaybackState(asked!).waitingFor).toHaveLength(2);

    await service.setMediaReady(roomId, "a", 1, true);
    expect((await service.getRoom(roomId)).timeline?.isPlaying).toBe(false);
    const started = await service.setMediaReady(roomId, "b", 1, true);
    expect(started?.timeline?.isPlaying).toBe(true);
  });

  it("holds the movie while one side loads, then carries on from the same spot", async () => {
    const { service, clock, roomId, intent, bothReady, place } = await couple();
    await bothReady();
    await intent("play");
    clock.now += 10_250;

    const held = await service.setMediaReady(roomId, "b", 1, false);
    expect(held?.timeline).toMatchObject({ isPlaying: false, reason: "buffer-pause" });
    clock.now += 60_000;
    expect(await place()).toBeCloseTo(10);

    const resumed = await service.setMediaReady(roomId, "b", 1, true);
    expect(resumed?.timeline).toMatchObject({ isPlaying: true, reason: "resume" });
    expect(resumed?.timeline?.mediaTimeSeconds).toBeCloseTo(10);
  });

  it("can carry on without waiting, and waits again next time", async () => {
    const { service, roomId, intent, bothReady } = await couple();
    await bothReady();
    await intent("play");
    await service.setMediaReady(roomId, "b", 1, false);
    expect((await service.skipWait(roomId)).timeline?.isPlaying).toBe(true);

    await service.setMediaReady(roomId, "b", 1, true);
    const held = await service.setMediaReady(roomId, "b", 1, false);
    expect(held?.timeline?.isPlaying).toBe(false);
  });

  it("keeps playing after a skip and clamps it to the movie", async () => {
    const { intent, seek, bothReady } = await couple();
    await bothReady();
    await intent("play");
    expect((await seek(50))?.timeline).toMatchObject({
      isPlaying: true,
      mediaTimeSeconds: 50,
    });
    expect((await seek(9_999))?.timeline?.mediaTimeSeconds).toBe(100);
  });

  it("ignores repeated commands and commands about the previous movie", async () => {
    const { service, roomId, seek } = await couple();
    const command = { type: "seek", roomId, roomEpoch: 1, targetSeconds: 5, cmdId: "x" } as const;
    expect(await service.applyIntent(command)).not.toBeNull();
    expect(await service.applyIntent(command)).toBeNull();

    const next = await service.selectMovie(roomId, movie("movie-2"));
    expect(next.timeline?.roomEpoch).toBe(2);
    expect(await seek(40, 1)).toBeNull();
    expect(await service.setMediaReady(roomId, "a", 1, true)).toBeNull();
  });

  it("remembers the place in each movie and restarts a finished one", async () => {
    const { service, roomId, seek } = await couple();
    await seek(42);
    await service.selectMovie(roomId, null);
    const back = await service.selectMovie(roomId, movie());
    expect(back.timeline).toMatchObject({ roomEpoch: 2, mediaTimeSeconds: 42 });

    await seek(99.5, 2);
    await service.selectMovie(roomId, movie("movie-2"));
    const again = await service.selectMovie(roomId, movie());
    expect(again.timeline?.mediaTimeSeconds).toBe(0);
  });

  it("lets a new screen in once one of the two has gone", async () => {
    const { service, roomId } = await couple();
    await expect(service.joinParticipant(roomId, { clientId: "phone" })).rejects.toThrow();
    await service.setParticipantConnected(roomId, "a", false);
    const joined = await service.joinParticipant(roomId, { clientId: "phone" });
    expect(joined.room.participants.map((person) => person.clientId)).toEqual(["b", "phone"]);
  });

  it("pauses and keeps the place when somebody leaves", async () => {
    const { service, clock, roomId, intent, bothReady } = await couple();
    await bothReady();
    await intent("play");
    clock.now += 5_250;
    await service.setParticipantConnected(roomId, "b", false);
    const paused = await service.pauseForAbsence(roomId);
    expect(paused.timeline).toMatchObject({ isPlaying: false, reason: "partner-left" });
    expect(paused.timeline?.mediaTimeSeconds).toBeCloseTo(5);
  });

  it("stores a chat line once", async () => {
    const { service, roomId } = await couple();
    expect(await service.addMessage(roomId, "b", "m1", "hi")).toMatchObject({
      authorId: "b",
      text: "hi",
    });
    expect(await service.addMessage(roomId, "b", "m1", "hi")).toBeNull();
    expect((await service.getSnapshot(roomId)).messages).toHaveLength(1);
  });
});
