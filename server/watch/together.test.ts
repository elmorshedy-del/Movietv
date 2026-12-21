import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import type { Server as HttpServer } from "node:http";
import { io as createClient } from "socket.io-client";
import { closeHttpServer, createHttpServer } from "../http-server";
import { createServer } from "../index";
import { WatchAuth } from "./auth";
import { MovieLibrary, UPLOAD_PART_BYTES } from "./library";
import { LocalMediaStorage } from "./storage";
import { createWatchTogether, type WatchTogether } from "./together";

let folder: string;
let server: HttpServer;
let together: WatchTogether;
let url: string;

beforeEach(async () => {
  folder = await mkdtemp(path.join(tmpdir(), "watch-"));
  together = createWatchTogether({
    passcode: "our-secret",
    mediaDir: folder,
    s3: null,
    turn: null,
  });
  server = createHttpServer(createServer({ watchRouter: together.router }));
  together.attach(server);
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  const address = server.address();
  url = `http://127.0.0.1:${typeof address === "object" ? address?.port : 0}`;
});

afterEach(async () => {
  await together.close();
  await closeHttpServer(server);
  await rm(folder, { recursive: true, force: true });
});

async function signIn(): Promise<string> {
  const response = await fetch(`${url}/api/watch/session`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ passcode: "our-secret" }),
  });
  return response.headers.get("set-cookie")!.split(";")[0]!;
}

describe("Watch Together server", () => {
  it("keeps strangers out of the shelf, the movies and the live room", async () => {
    for (const place of ["movies", "movies/x/play", "movies/x/file", "ice"]) {
      expect((await fetch(`${url}/api/watch/${place}`)).status).toBe(401);
    }
    const socket = createClient(url, { transports: ["websocket"], reconnection: false });
    await new Promise((resolve) => socket.once("connect_error", resolve));
    expect(socket.connected).toBe(false);
    socket.close();
  });

  it("refuses changes sent from another website", async () => {
    const response = await fetch(`${url}/api/watch/movies/x`, {
      method: "DELETE",
      headers: { Cookie: await signIn(), Origin: "https://elsewhere.example" },
    });
    expect(response.status).toBe(403);
  });

  it("stores an uploaded movie and serves any slice of it", async () => {
    const headers = { Cookie: await signIn(), "Content-Type": "application/json" };
    const post = (place: string, body?: unknown) =>
      fetch(`${url}/api/watch/${place}`, {
        method: "POST",
        headers,
        body: body === undefined ? undefined : JSON.stringify(body),
      });
    const content = "0123456789";
    const ticket = await (
      await post("uploads", {
        title: "Ours",
        fileName: "ours.mp4",
        byteLength: content.length,
        durationMs: 60_000,
      })
    ).json();
    expect((await post(`uploads/${ticket.movieId}/finish`)).status).toBe(409);
    await fetch(`${url}/api/watch/uploads/${ticket.movieId}/parts/1`, {
      method: "PUT",
      headers: { Cookie: headers.Cookie },
      body: content,
    });
    expect((await post(`uploads/${ticket.movieId}/finish`)).status).toBe(200);

    const play = await (
      await fetch(`${url}/api/watch/movies/${ticket.movieId}/play`, { headers })
    ).json();
    const slice = await fetch(url + play.url, {
      headers: { Cookie: headers.Cookie, Range: "bytes=3-5" },
    });
    expect(slice.status).toBe(206);
    expect(await slice.text()).toBe("345");
  });
});

describe("MovieLibrary", () => {
  it("carries on an interrupted upload and remembers movies after a restart", async () => {
    const storage = new LocalMediaStorage(folder);
    const request = {
      title: "Long one",
      fileName: "long.mp4",
      byteLength: UPLOAD_PART_BYTES + 3,
      durationMs: 1_000,
    };
    const first = await new MovieLibrary(storage).startUpload(request);
    await new MovieLibrary(storage).putPart(first.movieId, 2, Buffer.from("end"));

    const later = new MovieLibrary(storage);
    const resumed = await later.startUpload(request);
    expect(resumed).toMatchObject({ movieId: first.movieId, partCount: 2, doneParts: [2] });
    await expect(later.putPart(first.movieId, 1, Buffer.from("short"))).rejects.toThrow();
    await later.putPart(first.movieId, 1, Buffer.alloc(UPLOAD_PART_BYTES));
    await later.finishUpload(first.movieId);

    const [movie] = await new MovieLibrary(storage).list();
    expect(movie).toMatchObject({ id: first.movieId, title: "Long one" });
    expect(await storage.list("uploads/")).toEqual([]);
  });
});

describe("WatchAuth", () => {
  it("accepts only its own unexpired cookies and stops guessing", () => {
    let now = 1_000;
    const auth = new WatchAuth("our-secret", () => now);
    const result = auth.signIn("our-secret", "me", true);
    const cookie = "cookie" in result ? result.cookie.split(";")[0]! : "";
    expect(auth.isSignedIn(cookie)).toBe(true);
    expect(new WatchAuth("changed-code", () => now).isSignedIn(cookie)).toBe(false);
    now += 91 * 24 * 60 * 60 * 1000;
    expect(auth.isSignedIn(cookie)).toBe(false);

    for (let i = 0; i < 10; i += 1) auth.signIn("guess", "stranger", true);
    expect(auth.signIn("our-secret", "stranger", true)).toEqual({ error: "too-many-attempts" });
    expect(auth.signIn("our-secret", "me", true)).toHaveProperty("cookie");
  });
});
