# The site's password

One password opens the whole site. It is the `SITE_PASSWORD` variable on the server
(Render: the service, **Environment**). It is never in this repository or in anything
sent to the browser.

- At least 6 characters. Capitals and extra spaces don't matter, so phones can't get
  it wrong. A few words are safer than a date or a name.
- Without it, or if it is too short, the deployed site stays closed.
- Changing it signs every device out.
- A device stays signed in until it has been away for 90 days, or until "Lock the
  site" at the bottom of a page is pressed.

## What is protected

- Every API route except `/api/ping` and `/api/session`, the Watch Together room and
  its live connection. The check is in `server/index.ts`, before any other route.
- The site's own code. Until someone signs in, `server/static-site.ts` sends only the
  files `index.html` names, which are the password screen.
- Guessing: 10 wrong tries per visitor and 30 in total per 15 minutes. Each check
  runs scrypt, which is slow on purpose.
- The session cookie is signed with a key made from the password, is hidden from
  scripts, and is only sent over HTTPS.

It does not protect the upstream at `IPTV_UPSTREAM_ORIGIN`, which has its own rules.

## Working on it

`pnpm dev` is open unless `SITE_PASSWORD` is set. The screen is
`client/components/door/`: `Door.tsx` is the form, `night-sky.ts` the animation. With
"reduce motion" on, the heart appears without movement and the screen fades.
