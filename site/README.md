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
| `TINYFN_API_KEY`    | optional | Consent-based device detection                        |
| `MUX_DATA_KEY`      | optional | Mux analytics (not wired until a valid integration is confirmed) |
| `SITE_PASSWORD`     | optional | Password gate for private distributions               |
| `GATE_SECRET`       | optional | Separate signing secret for the gate cookie            |

3. Deploy. `netlify.toml` publishes `dist`, bundles `netlify/functions`, adds the SPA fallback and
   the security headers (CSP, HSTS, `X-Frame-Options: DENY`, `nosniff`, Referrer-Policy,
   Permissions-Policy).

## How the pieces fit

```
index.html               Vite entry
netlify.toml             Build, redirects, security headers
netlify/functions/       tmdb.mjs · integrations.mjs · gate.mjs
netlify/shared/gate.mjs   HMAC cookie helpers for the optional gate
public/                  manifest, service worker, icons, favicon
src/
  app/                   providers + router (App.tsx)
  components/            layout, cards, rows, hero, modal, PIN pad, states…
  pages/                 install, profiles, home, browse, anime, search,
                         details, my list, downloads, settings, 404
  player/                player overlay + server registry
  services/              TMDB client and types
  storage/               profiles, per-profile library, settings, PIN,
                         downloads (IndexedDB), localStorage helpers
  config/sources.ts      authorized streams/downloads (empty by default)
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
only HTTPS. The manager shows progress, status, storage usage, and supports cancel and delete.
Protected streams are never extracted.

### Optional password gate

Set `SITE_PASSWORD` in the environment to require a password once per browser. The check happens
in `gate.mjs`; the browser receives an HttpOnly HMAC-signed cookie and never sees the password.
Leave it unset for a public site.

### TinyFn device detection (optional, consented)

Settings → Playback → *Detect my device* explains what is sent (the browser user agent, nothing
else) and asks first. The call is proxied by `integrations.mjs`; without `TINYFN_API_KEY` the
feature reports that it isn't configured. The result only tunes the video fit.

### Security notes

- TMDB/TinyFn/Mux credentials are server-side only; nothing secret is in the bundle.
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
