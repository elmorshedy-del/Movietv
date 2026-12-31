import { createServer } from "node:http";
import { Readable } from "node:stream";
import { pipeline } from "node:stream/promises";
import { setTimeout as wait } from "node:timers/promises";
import { fileURLToPath } from "node:url";
import { open, seal } from "./link.mjs";

/**
 * Carries video from the TV provider to the For You site.
 *
 * The site hands out short-lived sealed links; only links it sealed work here,
 * and nothing in them can be read by the browser. The provider sees one viewer
 * even when two screens play the same film.
 */

const CHUNK = 4 * 1024 * 1024;
/** Kept for the second screen, which plays the same film a moment later. */
const KEPT_CHUNKS = 12;
const LINK_MS = 12 * 60 * 60 * 1000;
const ANSWER_MS = 20_000;
const CHECK_KEPT_MS = 30_000;
const AGENT = { "User-Agent": "VLC/3.0.20 LibVLC/3.0.20" };
const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "Range",
  "Access-Control-Expose-Headers": "Content-Length, Content-Range, Accept-Ranges",
  "Cache-Control": "no-store",
  "X-Content-Type-Options": "nosniff",
};

export function createRelay(env) {
  const base = String(env.TV_URL ?? "").trim().replace(/\/+$/, "");
  const chunks = new Map();
  const arriving = new Map();
  const sizes = new Map();
  let turn = Promise.resolve();
  let lastCheck = { atMs: 0, text: "" };

  const providerUrl = ({ kind, id, ext }) =>
    `${base}/${kind}/${encodeURIComponent(env.TV_USERNAME)}/${encodeURIComponent(env.TV_PASSWORD)}/${encodeURIComponent(id)}.${ext}`;

  /** A slot takes a moment to free up after the last channel, so ask again before giving up. */
  async function ask(url, headers, signal) {
    let status = 0;
    for (let attempt = 0; attempt < 6; attempt += 1) {
      if (attempt) await wait(600 * attempt, undefined, { signal });
      const late = new AbortController();
      const timer = setTimeout(() => late.abort(new Error("The provider was too slow")), ANSWER_MS);
      let response;
      try {
        response = await fetch(url, {
          headers: { ...AGENT, ...headers },
          signal: signal ? AbortSignal.any([signal, late.signal]) : late.signal,
        });
      } finally {
        clearTimeout(timer);
      }
      if (response.ok) return response;
      status = response.status;
      await response.body?.cancel();
      console.warn(`${new URL(response.url || url).host} answered ${status}`);
      if (status === 403 || status === 404) break;
    }
    throw Object.assign(new Error(`HTTP ${status}`), { busy: status === 458 || status === 429 });
  }

  async function fetchChunk(item, film, index) {
    const from = index * CHUNK;
    const response = await ask(providerUrl(item), { Range: `bytes=${from}-${from + CHUNK - 1}` });
    const size = Number(response.headers.get("content-range")?.match(/\/(\d+)$/)?.[1]);
    if (response.status !== 206 || !size) {
      await response.body?.cancel();
      throw new Error("The provider doesn't send films in pieces");
    }
    const bytes = new Uint8Array(await response.arrayBuffer());
    if (bytes.length !== Math.min(CHUNK, size - from)) throw new Error("A piece arrived incomplete");
    sizes.set(film, size);
    chunks.set(`${film}#${index}`, bytes);
    while (chunks.size > KEPT_CHUNKS) chunks.delete(chunks.keys().next().value);
    return bytes;
  }

  async function chunk(item, film, index) {
    const key = `${film}#${index}`;
    const kept = chunks.get(key);
    if (kept) {
      chunks.delete(key);
      chunks.set(key, kept);
      return kept;
    }
    let coming = arriving.get(key);
    if (!coming) {
      // One request at a time: both screens together still count as one viewer.
      coming = turn
        .then(() => fetchChunk(item, film, index))
        .finally(() => arriving.delete(key));
      turn = coming.catch(() => {});
      arriving.set(key, coming);
    }
    return coming;
  }

  async function film(request, response, item, signal) {
    const name = `${item.kind}/${item.id}.${item.ext}`;
    const range = request.headers.range?.match(/^bytes=(\d+)-(\d*)$/);
    const start = Number(range?.[1] ?? 0);
    if (sizes.has(name) && start >= sizes.get(name)) {
      response.writeHead(416, { ...CORS, "Content-Range": `bytes */${sizes.get(name)}` }).end();
      return;
    }
    const first = await chunk(item, name, Math.floor(start / CHUNK));
    const size = sizes.get(name);
    const end = Math.min(range?.[2] ? Number(range[2]) : size - 1, size - 1);
    if (end < start) {
      response.writeHead(416, { ...CORS, "Content-Range": `bytes */${size}` }).end();
      return;
    }
    response.writeHead(range ? 206 : 200, {
      ...CORS,
      "Accept-Ranges": "bytes",
      "Content-Type": "video/mp4",
      "Content-Length": end - start + 1,
      ...(range ? { "Content-Range": `bytes ${start}-${end}/${size}` } : {}),
    });
    if (request.method === "HEAD") {
      response.end();
      return;
    }
    async function* pieces() {
      let ready = first;
      for (let at = start; at <= end && !signal.aborted; ) {
        const index = Math.floor(at / CHUNK);
        const bytes = ready ?? (await chunk(item, name, index));
        ready = null;
        const piece = bytes.subarray(at - index * CHUNK, Math.min(bytes.length, end - index * CHUNK + 1));
        at += piece.length;
        yield piece;
      }
    }
    await pipeline(Readable.from(pieces(), { objectMode: false }), response, { signal });
  }

  /** Points every piece of a live playlist back at this relay. */
  async function playlist(upstream, response) {
    const until = Date.now() + LINK_MS;
    const lines = (await upstream.text()).split("\n").map((raw) => {
      const line = raw.trim();
      if (!line || line.startsWith("#")) return line;
      return `/v/${seal(env, { url: new URL(line, upstream.url).toString(), until })}`;
    });
    response
      .writeHead(200, { ...CORS, "Content-Type": "application/vnd.apple.mpegurl" })
      .end(lines.join("\n"));
  }

  async function live(response, item, signal) {
    const upstream = await ask(item.url ?? providerUrl(item), {}, signal);
    const type = upstream.headers.get("content-type") ?? "";
    if (item.ext === "m3u8" || /mpegurl/i.test(type)) {
      await playlist(upstream, response);
      return;
    }
    response.writeHead(200, { ...CORS, "Content-Type": "video/mp2t" });
    await pipeline(Readable.fromWeb(upstream.body), response, { signal });
  }

  /** Opened by a person to see whether everything is in order. */
  async function check() {
    if (!base || !env.TV_USERNAME || !env.TV_PASSWORD) return "The TV login is missing.";
    if (Date.now() - lastCheck.atMs < CHECK_KEPT_MS) return lastCheck.text;
    let text = "The video relay is on, but the TV provider doesn't answer.";
    try {
      const query = new URLSearchParams({ username: env.TV_USERNAME, password: env.TV_PASSWORD });
      const answer = await fetch(`${base}/player_api.php?${query}`, {
        headers: AGENT,
        signal: AbortSignal.timeout(ANSWER_MS),
      });
      const account = answer.ok ? (await answer.json()).user_info : null;
      if (account?.auth === 1 && account.status === "Active") {
        text = "The video relay is on, and the TV provider accepts it.";
      } else if (answer.ok) text = "The video relay is on, but the TV login has ended or is wrong.";
      else text = `The video relay is on, but the TV provider refuses it (${answer.status}).`;
    } catch {
      // The sentence above says it.
    }
    lastCheck = { atMs: Date.now(), text };
    return text;
  }

  return createServer(async (request, response) => {
    const gone = new AbortController();
    response.on("close", () => gone.abort());
    const say = (status, text) =>
      response.writeHead(status, { ...CORS, "Content-Type": "text/plain; charset=utf-8" }).end(text);
    try {
      if (request.method === "OPTIONS") return void response.writeHead(204, CORS).end();
      if (request.method !== "GET" && request.method !== "HEAD") return void say(405, "Not allowed");
      const { pathname } = new URL(request.url ?? "/", "http://relay");
      if (pathname === "/") return void say(200, await check());
      const sealed = pathname.match(/^\/v\/([\w-]{20,4000})$/)?.[1];
      if (!sealed) return void say(404, "Not found");
      const item = open(env, sealed);
      if (!item) return void say(403, "This link has ended.");
      if (item.kind === "movie" || item.kind === "series") {
        await film(request, response, item, gone.signal);
      } else await live(response, item, gone.signal);
    } catch (error) {
      if (gone.signal.aborted) return;
      // Addresses hold the login, so only the message is written down.
      console.error("provider:", String(error?.message ?? error).split("http")[0]);
      if (response.headersSent) response.destroy();
      else say(error?.busy ? 503 : 502, "The TV provider didn't answer.");
    }
  });
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const port = Number(process.env.PORT) || 4410;
  createRelay(process.env).listen(port, "127.0.0.1", () => console.log(`Video relay on port ${port}`));
}
