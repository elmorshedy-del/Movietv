# Live TV architecture

The MovieTV frontend never knows provider stream ids and never reads the full IPTV catalog.

## The three layers

1. `content.ts` — product configuration. This is the only file normally edited to add/remove/reorder channels.
2. `catalog.ts` — provider adapter. It fetches the live KoraZero IPTV Lab catalog, caches it, resolves curated channel identities against changing provider names, and mints playback URLs only when a viewer opens a channel.
3. `service.ts` — assembles product-facing home/section/playback responses. Routes in `server/routes/tv.ts` stay thin.

## Add a channel

1. Add one `CHANNELS` entry with a stable product id, label, and one or more provider-name aliases.
2. Add that id to the one `SECTION_CHANNELS` list where it belongs. The order there is the order on the site.
3. Run `pnpm test` and `pnpm typecheck`.

Do **not** copy a current provider `streamId` into configuration. The upstream catalog can rebuild those ids. The resolver deliberately matches identity from names and rejects excluded near-misses instead.

## Add or rename a section

The sections and their names are `TV_SECTIONS` in `shared/tv.ts`. The home page rows and the choices on "What's on now" both read that list, so they always match. A new section also needs its channels in `SECTION_CHANNELS`.

A channel belongs to exactly one section; a test fails if it is listed twice.

## What's on now

`guide.ts` reads published XMLTV schedules (a few MB a day, streamed and filtered so they are never held whole) and `GET /api/tv/now` returns the current and next programme per channel, with artwork, episode and description where the schedule has them. `GET /api/tv/timeline` returns the next six hours for the guide view. It loads in the background, refreshes every six hours, and any failure only means no programme names.

To give a channel a schedule, add it to `GUIDE_CHANNELS` after checking that the schedule describes the same country's broadcast. Leave a channel out rather than guess; it then shows its name only.

## Playback

`GET /api/tv/channel/:channelId` resolves the current best same-channel variant and asks the existing KoraZero IPTV Lab backend for short-lived playback URLs. The browser prefers MPEG-TS when supported and falls back to HLS. If a feed fails, the watch page requests the next ranked **same-channel** variant. It never falls sideways into a different channel.

## Environment

`IPTV_UPSTREAM_ORIGIN` optionally overrides the upstream origin. It defaults to `https://korazero.com`.

`TV_GUIDE_ORIGIN` optionally overrides where the schedule files are downloaded from.

No IPTV credentials belong in this repository.

## Preview without the provider

With `TV_PREVIEW=1` the site shows every channel with its real schedule while the
provider's list can't load; opening one shows a picture instead of playing. The
real channels take over within a minute of returning. Remove the variable once
the subscription is back, so an outage is reported honestly.
