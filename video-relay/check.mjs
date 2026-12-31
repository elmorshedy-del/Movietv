import { seal } from "./link.mjs";

/**
 * Plays a little of one film through the running relay, the way two people
 * watching together would. Usage: node check.mjs https://the-relay-address
 */
const relay = (process.argv[2] ?? "http://127.0.0.1:4410").replace(/\/+$/, "");
const env = process.env;
const base = String(env.TV_URL ?? "").trim().replace(/\/+$/, "");
const MB = 1024 * 1024;

async function list(params) {
  const query = new URLSearchParams({ username: env.TV_USERNAME, password: env.TV_PASSWORD, ...params });
  const response = await fetch(`${base}/player_api.php?${query}`, { signal: AbortSignal.timeout(60_000) });
  if (!response.ok) throw new Error(`The provider answered ${response.status}`);
  return response.json();
}

let failed = 0;
async function play(name, address, from, length, want = 206) {
  const began = Date.now();
  let note;
  try {
    const response = await fetch(address, {
      headers: { Range: `bytes=${from}-${from + length - 1}` },
      signal: AbortSignal.timeout(60_000),
    });
    const got = (await response.arrayBuffer()).byteLength;
    const good = response.status === want && (want !== 206 || got === length);
    note = `${good ? "PASS" : "FAIL"} (${response.status}, ${(got / MB).toFixed(1)} MB`;
    if (!good) failed += 1;
  } catch (error) {
    failed += 1;
    note = `FAIL (${error.message}`;
  }
  console.log(`${name}: ${note}, ${((Date.now() - began) / 1000).toFixed(1)} s)`);
}

console.log(await (await fetch(relay)).text());
let film;
for (const { category_id } of (await list({ action: "get_vod_categories" })).slice(0, 5)) {
  const films = await list({ action: "get_vod_streams", category_id });
  film = films.find(({ container_extension }) => container_extension === "mp4");
  if (film) break;
}
if (!film) throw new Error("No film to try");
const address = `${relay}/v/${seal(env, { kind: "movie", id: String(film.stream_id), ext: "mp4", until: Date.now() + 600_000 })}`;

await play("start of the film", address, 0, 8 * MB);
await play("jump ahead", address, 300 * MB, 8 * MB);
await Promise.all([
  play("two screens, first", address, 320 * MB, 16 * MB),
  play("two screens, second", address, 320 * MB, 16 * MB),
]);
await Promise.all([
  play("far apart, first", address, 100 * MB, 4 * MB),
  play("far apart, second", address, 400 * MB, 4 * MB),
]);
await play("a made-up link is refused", `${relay}/v/${"a".repeat(60)}`, 0, 1, 403);
console.log(failed ? `${failed} FAILED` : "ALL PASSED");
process.exitCode = failed ? 1 : 0;
