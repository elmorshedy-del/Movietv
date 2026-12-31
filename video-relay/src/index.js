import { DurableObject } from "cloudflare:workers";

/**
 * Carries video from the TV provider to the For You site.
 *
 * The site hands out short-lived sealed links; only links it sealed work here,
 * and nothing in them can be read by the browser. The provider's address and
 * login stay in this Worker's secrets.
 */

const CHUNK = 4 * 1024 * 1024;
/** Kept for the second screen, which plays the same film a moment later. */
const KEPT_CHUNKS = 10;
/** One answer stays under the free plan's limit of 50 requests. Players ask for the rest. */
const CHUNKS_PER_ANSWER = 8;
const LINK_HOURS = 12;
const AGENT = { "User-Agent": "VLC/3.0.20 LibVLC/3.0.20" };
const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "Range",
  "Access-Control-Expose-Headers": "Content-Length, Content-Range, Accept-Ranges",
  "Cache-Control": "no-store",
};
const TYPES = { mp4: "video/mp4", m4v: "video/mp4", mkv: "video/x-matroska" };

const say = (status, text) => new Response(text, { status, headers: CORS });
const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

function toText(bytes) {
  let binary = "";
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

function toBytes(text) {
  const binary = atob(text.replace(/-/g, "+").replace(/_/g, "/"));
  return Uint8Array.from(binary, (character) => character.charCodeAt(0));
}

/** The site makes the same key from the same login, so there is no extra password to set up. */
async function linkKey(env) {
  const secret = new TextEncoder().encode(`for-you video links\n${env.TV_USERNAME}\n${env.TV_PASSWORD}`);
  const digest = await crypto.subtle.digest("SHA-256", secret);
  return crypto.subtle.importKey("raw", digest, "AES-GCM", false, ["encrypt", "decrypt"]);
}

async function seal(env, item) {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const plain = new TextEncoder().encode(JSON.stringify(item));
  const sealed = new Uint8Array(
    await crypto.subtle.encrypt({ name: "AES-GCM", iv }, await linkKey(env), plain),
  );
  const whole = new Uint8Array(iv.length + sealed.length);
  whole.set(iv);
  whole.set(sealed, iv.length);
  return toText(whole);
}

async function open(env, text) {
  try {
    const whole = toBytes(text);
    const plain = await crypto.subtle.decrypt(
      { name: "AES-GCM", iv: whole.slice(0, 12) },
      await linkKey(env),
      whole.slice(12),
    );
    const item = JSON.parse(new TextDecoder().decode(plain));
    return item.until > Date.now() ? item : null;
  } catch {
    return null;
  }
}

/**
 * The provider sends video from servers that only have a number for an address,
 * and Workers can only reach servers by name. sslip.io gives every number a name.
 */
function named(address) {
  const url = new URL(address);
  if (/^\d+\.\d+\.\d+\.\d+$/.test(url.hostname) && !url.hostname.startsWith("127.")) {
    url.hostname = `${url.hostname.replaceAll(".", "-")}.sslip.io`;
  }
  return url.toString();
}

async function fetchNamed(address, headers) {
  let url = named(address);
  for (let hop = 0; hop < 4; hop += 1) {
    const response = await fetch(url, { headers, redirect: "manual" });
    const next = response.status >= 300 && response.status < 400 && response.headers.get("location");
    if (!next) return { response, url };
    await response.body?.cancel();
    url = named(new URL(next, url).toString());
  }
  throw new Error("Too many redirects");
}

function providerUrl(env, item) {
  const base = String(env.TV_URL).trim().replace(/\/+$/, "");
  const login = `${encodeURIComponent(env.TV_USERNAME)}/${encodeURIComponent(env.TV_PASSWORD)}`;
  return `${base}/${item.kind}/${login}/${encodeURIComponent(item.id)}.${item.ext}`;
}

/** Points every piece of a live playlist back at this Worker. */
async function playlist(env, response, address) {
  const until = Date.now() + LINK_HOURS * 3_600_000;
  const lines = (await response.text()).split("\n").map(async (raw) => {
    const line = raw.trim();
    if (!line || line.startsWith("#")) return line;
    return `/v/${await seal(env, { url: new URL(line, address).toString(), until })}`;
  });
  return new Response((await Promise.all(lines)).join("\n"), {
    headers: { ...CORS, "Content-Type": "application/vnd.apple.mpegurl" },
  });
}

export default {
  async fetch(request, env) {
    if (request.method === "OPTIONS") return new Response(null, { status: 204, headers: CORS });
    const { pathname } = new URL(request.url);
    if (pathname === "/") {
      const ready = Boolean(env.TV_URL && env.TV_USERNAME && env.TV_PASSWORD);
      return say(200, ready ? "The video relay is on." : "The TV login is missing.");
    }
    const sealed = pathname.match(/^\/v\/([\w-]{20,4000})$/)?.[1];
    if (!sealed || (request.method !== "GET" && request.method !== "HEAD")) return say(404, "Not found");
    const item = await open(env, sealed);
    if (!item) return say(403, "This link has ended.");

    // One place in the world talks to the provider, so it sees one viewer.
    const line = env.TV_LINE.get(env.TV_LINE.idFromName("line"), { locationHint: "weur" });
    const headers = new Headers({ "x-item": encodeURIComponent(JSON.stringify(item)) });
    if (request.headers.has("range")) headers.set("range", request.headers.get("range"));
    return line.fetch("https://line/", { method: request.method, headers });
  },
};

export class TvLine extends DurableObject {
  chunks = new Map();
  arriving = new Map();
  sizes = new Map();
  turn = Promise.resolve();

  async fetch(request) {
    const item = JSON.parse(decodeURIComponent(request.headers.get("x-item")));
    try {
      if (item.kind === "movie" || item.kind === "series") return await this.film(request, item);
      return await this.live(item);
    } catch (error) {
      console.error("provider", String(error?.message ?? error));
      return say(error?.busy ? 503 : 502, "The TV provider didn't answer.");
    }
  }

  /** A slot takes a moment to free up after the last channel, so ask again before giving up. */
  async ask(url, headers = {}) {
    let status = 0;
    for (let attempt = 0; attempt < 5; attempt += 1) {
      if (attempt) await wait(500 * attempt);
      const { response, url: address } = await fetchNamed(url, { ...AGENT, ...headers });
      if (response.ok) return { response, address };
      status = response.status;
      // Which of its servers refused, without the login that is in the address.
      const server = new URL(address).host;
      const why = (await response.text()).replace(/\s+/g, " ").slice(0, 120);
      console.warn(`${server} answered ${status}: ${why}`);
      if (status === 404) break;
    }
    const error = new Error(`HTTP ${status}`);
    error.busy = status === 458 || status === 429;
    throw error;
  }

  async live(item) {
    const { response, address } = await this.ask(item.url ?? providerUrl(this.env, item));
    const type = response.headers.get("content-type") ?? "";
    if (item.ext === "m3u8" || /mpegurl/i.test(type)) return playlist(this.env, response, address);
    return new Response(response.body, { headers: { ...CORS, "Content-Type": "video/mp2t" } });
  }

  async film(request, item) {
    const film = `${item.kind}/${item.id}.${item.ext}`;
    const range = request.headers.get("range")?.match(/^bytes=(\d+)-(\d*)/);
    const start = Number(range?.[1] ?? 0);
    if (this.sizes.has(film) && start >= this.sizes.get(film)) return say(416, "Past the end");

    const first = await this.chunk(item, film, Math.floor(start / CHUNK));
    const size = this.sizes.get(film);
    const asked = range?.[2] ? Number(range[2]) : size - 1;
    const most = (Math.floor(start / CHUNK) + CHUNKS_PER_ANSWER) * CHUNK - 1;
    const end = Math.min(asked, most, size - 1);
    const headers = {
      ...CORS,
      "Accept-Ranges": "bytes",
      "Content-Type": TYPES[item.ext] ?? "video/mp4",
      "Content-Length": String(end - start + 1),
      "Content-Range": `bytes ${start}-${end}/${size}`,
    };
    if (request.method === "HEAD") return new Response(null, { status: 206, headers });

    let at = start;
    let ready = first;
    const body = new ReadableStream({
      pull: async (controller) => {
        try {
          const index = Math.floor(at / CHUNK);
          const bytes = ready ?? (await this.chunk(item, film, index));
          ready = null;
          const from = at - index * CHUNK;
          const piece = bytes.slice(from, Math.min(bytes.length, end - index * CHUNK + 1));
          controller.enqueue(piece);
          at += piece.length;
          if (at > end) controller.close();
        } catch (error) {
          controller.error(error);
        }
      },
    });
    return new Response(body.pipeThrough(new FixedLengthStream(end - start + 1)), { status: 206, headers });
  }

  chunk(item, film, index) {
    const key = `${film}#${index}`;
    const kept = this.chunks.get(key);
    if (kept) {
      this.chunks.delete(key);
      this.chunks.set(key, kept);
      return Promise.resolve(kept);
    }
    let coming = this.arriving.get(key);
    if (!coming) {
      // One request at a time: both screens together still count as one viewer.
      coming = this.turn.then(() => this.fetchChunk(item, film, index)).finally(() => this.arriving.delete(key));
      this.turn = coming.catch(() => {});
      this.arriving.set(key, coming);
    }
    return coming;
  }

  async fetchChunk(item, film, index) {
    const from = index * CHUNK;
    const { response } = await this.ask(providerUrl(this.env, item), {
      Range: `bytes=${from}-${from + CHUNK - 1}`,
    });
    const size = Number(response.headers.get("content-range")?.match(/\/(\d+)$/)?.[1]);
    if (response.status !== 206 || !size) {
      await response.body?.cancel();
      throw new Error("The provider doesn't send films in pieces");
    }
    this.sizes.set(film, size);
    const bytes = new Uint8Array(await response.arrayBuffer());
    this.chunks.set(`${film}#${index}`, bytes);
    while (this.chunks.size > KEPT_CHUNKS) this.chunks.delete(this.chunks.keys().next().value);
    return bytes;
  }
}
