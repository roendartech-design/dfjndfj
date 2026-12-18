# MaceFlix update feed

This folder is what gets pushed to the public repo `roendartech-design/dfjndfj`.
It contains only the update manifest and the signed APK:

- `version.json` - read by the app on startup (FEED_URL in UpdateChecker.kt)
- `MaceFlix-7.9.apk` - the signed release APK users download

## Push it

Run these commands in PowerShell (GitHub asks for your credentials the first time):

```powershell
cd C:\Users\RoendarGLS\Documents\Standaardproject\AnyFilm-main\update-feed
git init
git add version.json MaceFlix-7.9.apk
git commit -m "MaceFlix 7.9"
git branch -M main
git remote add origin https://github.com/roendartech-design/dfjndfj.git
git push -u origin main
```

## Releasing a new version later

1. Build it: `.\gradlew.bat :app:assembleRelease`
2. Copy `app\build\outputs\apk\release\app-release.apk` here as `MaceFlix-<version>.apk`
3. Bump `versionCode` / `versionName` / `url` / `changelog` in `version.json`
4. `git add . ; git commit -m "MaceFlix <version>" ; git push`

> IMPORTANT: never push the app source or `release-key.jks`, `key.properties`,
> and never commit API keys to a public repo. Only the APK + version.json belong here.
