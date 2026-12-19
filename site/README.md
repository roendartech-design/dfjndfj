# MaceFlix

**Stream More. Pay Less.**

A premium black-and-crimson streaming web app for movies, series and anime, with five local
profiles, a personal list, watch history, Continue Watching, a downloads manager and PWA install.
Built as a static Vite + React app with Netlify Functions for the server-side pieces, so it deploys
to Netlify out of the box.

---

## Quick start

```bash
npm install
cp .env.example .env        # then fill in TMDB_ACCESS_TOKEN (or TMDB_API_KEY)
npm run dev                 # http://localhost:5173
```

`npm run dev` also serves the Netlify Functions (via a small Vite middleware), so the whole app
works locally without `netlify dev`.

### Scripts

| Script             | What it does                                        |
| ------------------ | --------------------------------------------------- |
| `npm run dev`      | Dev server with functions                            |
| `npm run build`    | Production build to `dist/` (minified, no source maps) |
| `npm run preview`  | Preview the production build                         |
| `npm test`         | Unit tests (Vitest)                                  |
| `npm run typecheck`| TypeScript check                                     |
| `npm run icons`    | Regenerate the PWA icons                             |

## Deploying to Netlify

1. Push the project to a repository and connect it in Netlify (or run `netlify deploy --prod`).
2. Add the environment variables under **Site settings → Environment variables**:

| Variable            | Required | Purpose                                              |
| ------------------- | -------- | ---------------------------------------------------- |
| `TMDB_ACCESS_TOKEN` | yes (or API key) | TMDB catalogue, used only by `netlify/functions/tmdb.mjs` |
| `TMDB_API_KEY`      | alternative | Used if no access token is set                  |
| `SITE_PASSWORD`     | optional | Password gate for private distributions               |
| `GATE_SECRET`       | optional | Separate signing secret for the gate cookie            |
| `ADMIN_PASSWORD`    | optional | Admin token for the license API and account tool      |
| `SMTP_HOST` etc.    | optional | Gmail SMTP for account emails (`SMTP_PASSWORD`, …)     |

3. Deploy. `netlify.toml` publishes `dist`, bundles `netlify/functions`, adds the SPA fallback and
   the security headers (CSP, HSTS, `X-Frame-Options: DENY`, `nosniff`, Referrer-Policy,
   Permissions-Policy).

### Android app

The install page links to the **Android APK** page (`/download`), which resolves the signed APK
from the MaceFlix update feed (`version.json` on GitHub), shows the version, build number and
changelog, and explains the phone/tablet and Android TV install steps. The feed is fetched on
demand, never at boot.

## How the pieces fit

```
index.html               Vite entry
netlify.toml             Build, redirects, security headers
netlify/functions/       tmdb.mjs · gate.mjs · license.mjs
netlify/shared/          gate.mjs (HMAC cookie helpers) · licenses.mjs (license store)
public/                  manifest, service worker, icons, favicon
src/
  app/                   providers + router (App.tsx)
  components/            layout, cards, rows, hero, modal, PIN pad, states…
  pages/                 install, download, profiles, home, browse, anime,
                         search, details, my list, downloads, settings, 404
  player/                player overlay + server registry
  services/              TMDB client and types
  storage/               profiles, per-profile library, settings, PIN,
                         downloads (IndexedDB), localStorage helpers
  config/sources.ts      authorized streams/downloads (empty by default)
  lib/device.ts          local-only device classification for video fit
  test/                  unit tests
```

### Profiles & data

Five local profiles max, each with its own My List, history, Continue Watching and recent
searches. Everything is stored in `localStorage` on the device (download blobs live in
IndexedDB). There is no MaceFlix account and nothing is uploaded.

### Playback

`src/player/servers.ts` only lists sources that can legally play the content:

- **Official Trailer** - the official YouTube trailer from TMDB metadata, embedded through
  `youtube-nocookie.com`.
- **Licensed Stream** - only if you map a title to an authorized HTTPS video URL in
  `src/config/sources.ts`.

The CineSrc / BingeAPI / EmbedMaster style embeds are intentionally **not** included: they are not
licensed distributors of the films in the catalogue. Don't add them.

The player remembers the last server, supports fullscreen, TV season/episode selection,
previous/next episode, retry, loading and error states, and a landscape-friendly layout.

### Downloads

Only files from hosts you explicitly authorize in `src/config/sources.ts` can be downloaded, and
only HTTPS. The manager shows progress, status, storage usage, plays completed files from
IndexedDB, and supports cancel and delete. Protected streams are never extracted.

### Optional password gate

Set `SITE_PASSWORD` in the environment to require a password once per browser. The check happens
in `gate.mjs`; the browser receives an HttpOnly HMAC-signed cookie and never sees the password.
Leave it unset for a public site. If the gate cannot be checked, the app fails closed; a recently
verified status is cached so an installed PWA can still open its shell offline.

A valid license key or account also unlocks the same gate.

### License keys & accounts

`netlify/functions/license.mjs` is the license API behind the account tool and the site gate,
backed by `netlify/shared/licenses.mjs`:

- Keys look like `MFX-XXXX-XXXX-XXXX-XXXX`. Records live in **Netlify Blobs** on Netlify and in
  a gitignored local file during `vite dev`.
- `POST { action: "validate", key, hwid }` checks a key and binds it to the first device.
- `POST { action: "login", username, password }` signs in an account created by the account
  tool. Passwords are stored as salted scrypt hashes, never in plain text.
- A successful validate/login sets the same signed gate cookie the password gate uses. Its
  lifetime is capped by the license expiry, so an expired account locks the site again.
- Admin actions require the `x-admin-token` header equal to `ADMIN_PASSWORD`:
  `admin_create`, `admin_upsert_license`, `admin_create_account`, `admin_revoke`,
  `admin_reset_hwid`, `admin_list`, `admin_email`.
- `admin_email` sends account details through `SMTP_HOST`, `SMTP_PORT`, `SMTP_USERNAME`,
  `SMTP_PASSWORD`, `SMTP_FROM` and `SMTP_TLS`.

The Windows account tool (`account-tool\`) creates licenses and accounts, emails the
credentials and syncs them to this API (site URL and admin token under Email → MaceFlix site).

### Device detection

Settings → Playback → *Detect my device* classifies the device locally from the browser's screen
size and user agent. Nothing leaves the device. The result only tunes video fit: fill on phones,
letterbox on tablets, desktops and TVs.

The TinyFn device-detection endpoint from the original brief is not part of TinyFn's current API
(it returns 404 and is absent from its OpenAPI schema), so MaceFlix does not send user agents to it.
Mux analytics is likewise not enabled: there is no Mux player integration to attach it to, and the
app works without either service.

### Security notes

- TMDB credentials are server-side only; nothing secret is in the bundle.
- The production build is minified with no source maps.
- CSP restricts scripts/styles/images/frames to what the app needs.
- Devtools blocking (right-click, F12, Ctrl+Shift+I/J/C/U) is a **casual deterrent**, not
  protection. Anyone determined can still inspect client code. It can be turned off in Settings.
- The optional PIN lock is a convenience lock for a shared device, stored as a salted SHA-256
  hash. It is not encryption.

> **Key hygiene:** your build prompt contained live API keys and tokens in plain text. Rotate
> every key that has been shared, keep the prompt out of any public repository, and put real
> values only in `.env` (gitignored) or the Netlify UI.

## Attribution

Movie and TV metadata and artwork are provided by TMDB. This product uses the TMDB API but is
not endorsed or certified by TMDB. All titles, logos and artwork belong to their respective
owners. MaceFlix does not host or distribute video content; playback uses official trailers
embedded from YouTube. MaceFlix is not affiliated with any other streaming service.
