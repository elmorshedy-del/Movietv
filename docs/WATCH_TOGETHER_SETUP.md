# Watch Together: setup and how it works

One private room for two people, at `/watch-together`: a shared movie shelf,
playback that stays in step, chat, and voice.

The owner chose to build the feature as a whole instead of gate by gate, so this
file describes what exists. Where it differs from the older `WATCH_TOGETHER_*`
plans, this file is current.

## Turning it on (Railway)

It needs the long-running Node server (`pnpm build`, `pnpm start`). Static or
function hosting such as Netlify cannot hold the live connection.

1. In the Railway project choose **Create > Bucket**. Pick the region closest to
   both people; it cannot be changed later.
2. Open the bucket's **Credentials** tab, choose **Add to Service**, and select the
   website's service. The "AWS SDK" preset names are understood.
3. On the website's service add the variable `WATCH_PASSCODE`, at least 6
   characters. A long phrase is best: it is the only lock on the door.
4. Deploy, open **Watch Together**, enter a name and the code.

| Variable | Needed | Purpose |
| --- | --- | --- |
| `WATCH_PASSCODE` | yes | The shared code. Changing it signs every device out. |
| Bucket credentials | yes | From step 2. `BUCKET`, `ENDPOINT`, `ACCESS_KEY_ID`, `SECRET_ACCESS_KEY`, `REGION`, or the `AWS_*` equivalents. |
| `WATCH_S3_PATH_STYLE=1` | rarely | Only if the Credentials tab says the bucket is "path-style". |
| `CLOUDFLARE_TURN_KEY_ID`, `CLOUDFLARE_TURN_API_TOKEN` | optional | A relay for voice when the two networks cannot reach each other directly. |
| `WATCH_MEDIA_DIR` | home use | Keeps movies in a folder instead of a bucket. |

Run a single server instance: the live room is held in memory.

## Turning it on (Render)

`render.yaml` describes the whole site: the server plus a 20 GB disk for the movies,
which are then streamed through the server. A disk needs a paid plan and can grow but
not shrink. On the free plan the site works, but it sleeps after 15 quiet minutes and
anything uploaded is lost when it does. `WATCH_PASSCODE` is entered in Render.

## Movies

- MP4 only. H.264 picture with AAC sound plays everywhere. The upload window warns
  about formats that may not. HandBrake's "Fast 1080p30" preset gives the right kind.
- Uploads go from the browser straight to the bucket in 16 MB pieces. If one is
  interrupted, choosing the same file again carries on from there.
- Subtitles: `.srt` or `.vtt`, including older Arabic files that are not Unicode.

## How it behaves

- Buttons send requests; the server decides and both players follow, including the
  one who pressed. Small gaps are closed by playing up to 8% faster or slower,
  gaps over 1.5 s by jumping.
- The movie waits for whoever is loading. After 8 s the other can carry on alone.
- If somebody disappears for 5 s the movie pauses and keeps its place.
- A person is recognised by name: coming in with the same name on another device
  takes over that seat.
- The place in each movie and the last 200 chat lines are saved in the bucket.
- On iPhone and iPad an open microphone makes movie sound quieter and duller, so it
  is released whenever it is off, and turns itself off after 10 s of silence.
- iPhone full screen fills the page rather than using the system player, which
  would hide the chat.

## Where things are

- `server/watch/together.ts` puts it together; `room-service.ts` holds the rules;
  `storage.ts` and `library.ts` hold the movies; `api.ts` and `socket.ts` are the doors.
- `client/watch/player-sync.ts` keeps a player in step; `voice-call.ts` is the voice.
- `client/components/watch/` is everything on screen.
