# MaceFlix

MaceFlix web app, license API and signed Android release.

- Live site: https://maceflix.pages.dev
- Web app + Cloudflare Pages Functions: `site/`
- Signed APK: `MaceFlix-10.10.apk`
- Update manifest: `version.json`

The site is built with Vite + React and deployed to Cloudflare Pages. Licenses live in
the `LICENSES` KV namespace; the admin/license API is at `/api/license`.

## Release the APK

1. Build `:app:assembleRelease` in the Android project.
2. Copy the signed APK here as `MaceFlix-<version>.apk`.
3. Bump `version.json` (`versionCode`, `versionName`, `url`, `changelog`).
4. Commit and push.

> Never commit `.env`, `.dev.vars`, `release-key.jks`, `key.properties` or API keys.
> Only the signed APK, `version.json` and the site source belong in this repo.
