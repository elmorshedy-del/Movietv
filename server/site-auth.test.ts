import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import { request, type Server } from "node:http";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { createServer } from "./index";
import { closeHttpServer, createHttpServer } from "./http-server";
import { readSitePassword, SiteAuth } from "./site-auth";
import { serveSite } from "./static-site";

const cookieOf = (result: Awaited<ReturnType<SiteAuth["signIn"]>>) =>
  "cookie" in result ? result.cookie.split(";")[0]! : "";

describe("SiteAuth", () => {
  it("accepts the password however a phone types it, and nothing else", async () => {
    const auth = new SiteAuth("Our First Trip");
    expect(await auth.signIn(" our first  trip ", "her", true)).toHaveProperty("cookie");
    expect(await auth.signIn("our first tri", "her", true)).toEqual({ error: "wrong-password" });
    expect(await auth.signIn("", "her", true)).toEqual({ error: "wrong-password" });
  });

  it("signs every device out when the password changes, and after 90 days away", async () => {
    let now = 1_000;
    const nowMs = () => now;
    const auth = new SiteAuth("our-secret", { nowMs });
    const cookie = cookieOf(await auth.signIn("our-secret", "her", true));
    expect(auth.isSignedIn(cookie)).toBe(true);
    expect(new SiteAuth("our-secret", { nowMs }).isSignedIn(cookie)).toBe(true);
    expect(new SiteAuth("new-secret", { nowMs }).isSignedIn(cookie)).toBe(false);
    expect(auth.isSignedIn(cookie.replace(/=\d+/, "=99999999999999"))).toBe(false);
    now += 91 * 24 * 60 * 60 * 1000;
    expect(auth.isSignedIn(cookie)).toBe(false);
  });

  it("stops guessing, even when the guesses are sent all at once", async () => {
    let now = 1_000;
    const auth = new SiteAuth("our-secret", { nowMs: () => now });
    const guesses = await Promise.all(Array.from({ length: 14 }, (_, i) => auth.signIn(`guess-${i}`, "stranger", true)));
    expect(guesses.filter((guess) => "error" in guess && guess.error === "wrong-password")).toHaveLength(10);
    expect(await auth.signIn("our-secret", "stranger", true)).toEqual({ error: "too-many-attempts" });
    expect(await auth.signIn("our-secret", "her", true)).toHaveProperty("cookie");
    now += 16 * 60_000;
    expect(await auth.signIn("our-secret", "stranger", true)).toHaveProperty("cookie");
  });

  it("stays closed without a usable password", () => {
    expect(readSitePassword({ SITE_PASSWORD: "abc" })).toBeNull();
    expect(readSitePassword({})).toBeNull();
    expect(new SiteAuth(null).isSignedIn(undefined)).toBe(false);
  });
});

describe("the locked site", () => {
  let folder: string;
  let server: Server;
  let port: number;

  /** Sends the path exactly as written; fetch would tidy it up first. */
  const get = (place: string, cookie = "") =>
    new Promise<{ status: number; body: string }>((resolve, reject) => {
      request({ port, path: place, headers: cookie ? { cookie } : {} }, (response) => {
        let body = "";
        response.on("data", (chunk) => (body += chunk));
        response.on("end", () => resolve({ status: response.statusCode!, body }));
      })
        .on("error", reject)
        .end();
    });
  const post = (password: unknown, headers: Record<string, string> = {}) =>
    fetch(`http://127.0.0.1:${port}/api/session`, {
      method: "POST",
      headers: { "Content-Type": "application/json", ...headers },
      body: JSON.stringify({ password }),
    });

  beforeEach(async () => {
    folder = await mkdtemp(path.join(tmpdir(), "site-"));
    await mkdir(path.join(folder, "assets"));
    await writeFile(path.join(folder, "index.html"), '<script src="/assets/door.js"></script>');
    await writeFile(path.join(folder, "assets/door.js"), "DOOR");
    await writeFile(path.join(folder, "assets/Site.js"), "PRIVATE");
    const auth = new SiteAuth("our-secret");
    const app = createServer({ auth });
    serveSite(app, auth, folder);
    server = createHttpServer(app);
    await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
    const address = server.address();
    port = typeof address === "object" && address ? address.port : 0;
  });

  afterEach(async () => {
    await closeHttpServer(server);
    await rm(folder, { recursive: true, force: true });
  });

  it("sends strangers the password screen and nothing else", async () => {
    expect((await get("/now/movies")).body).toContain("/assets/door.js");
    expect((await get("/assets/door.js")).body).toBe("DOOR");
    expect((await get("/api/ping")).status).toBe(200);
    for (const place of ["home", "now", "timeline", "section/all", "channels?ids=hbo", "channel/hbo"]) {
      expect((await get(`/api/tv/${place}`)).status).toBe(401);
      expect((await get(`/API/tv/${place}`)).status).toBe(401);
    }
    for (const place of ["/assets/Site.js", "//assets/Site.js", "/%61ssets/Site.js", "/x/../assets/Site.js"]) {
      expect((await get(place)).body).not.toContain("PRIVATE");
    }
  });

  it("opens for the right password, sent from its own page", async () => {
    expect((await post("wrong-one")).status).toBe(401);
    expect((await post("")).status).toBe(400);
    expect((await post("our-secret", { Origin: "https://elsewhere.example" })).status).toBe(403);
    const response = await post("our-secret", { "X-Forwarded-Proto": "https" });
    const cookie = response.headers.get("set-cookie")!;
    expect(cookie).toMatch(/HttpOnly; SameSite=Lax; .*Secure/);
    expect((await get("/assets/Site.js", cookie.split(";")[0])).body).toBe("PRIVATE");
    expect(JSON.parse((await get("/api/session", cookie.split(";")[0])).body)).toEqual({
      hasPassword: true,
      signedIn: true,
    });
  });
});
