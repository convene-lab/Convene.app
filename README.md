<p align="center">
  <img src="public/Logo/favicon.png" width="96" alt="Convene icon">
</p>

<h1 align="center">Convene</h1>

<p align="center">A Wuthering Waves pull tracker for Android.</p>

Convene keeps your Convene history on your phone and shows where you stand on every banner: current
pity, past 5★ pulls and 50/50 results. With Shizuku it reads the history link from the game for you,
so there is nothing to copy or upload.

## Features

- **One-tap fetch** through Shizuku, with optional fetch on launch
- **Pity and history** for each banner, with 50/50 wins marked
- **Active banners** for your server
- **Home screen widget** with your pity and latest 5★
- **Multiple accounts**, switched automatically by UID
- **Backup and import**: exports to Downloads/Convene; reads Convene, WuwaTracker and WuWaPal files
- **Material You**: optional wallpaper colours on Android 12 or newer
- **Updates itself** for most changes, without reinstalling

Your pulls stay on your device. Fetching sends your history link to the game's own servers, and the
app checks GitHub for updates.

## Install

1. Download the APK from the [latest release](../../releases/latest) and install it (Android 8 or newer).
2. For one-tap fetch, install and start [Shizuku](https://shizuku.rikka.app/).
3. In the game, open **Convene → History**.
4. In the app, tap **Import → Fetch pulls** and allow access when asked.

Without Shizuku you can paste the history link or upload `Client.log` from **Import**, or load a backup
from **Settings → Import from file**. One-tap fetch supports the global version of the game only.

## Updates

The app checks for a new release when it opens. Most updates download in the background and apply the
next time you open it. Changes to the native parts (Shizuku, widget, icon, splash screen or
permissions) need the new APK, and the app tells you when that is the case. Your data is kept either way.

---

## Development

Next.js exported as static files and wrapped with Capacitor.

```sh
npm ci
npm run dev    # in the browser
npm test
npm run sync   # export into the Android project
```

Every push to `main` runs **Actions → Android APK**, which builds the APK and publishes a release.

### Signing

Releases are only published when a signing key is set up. Without one the workflow builds a debug APK,
which a newer build cannot install over. Create a key once (in Termux: `pkg install openjdk-21`):

```sh
keytool -genkeypair -v -keystore release.jks -alias convene -keyalg RSA -keysize 2048 -validity 10000
base64 -w0 release.jks
```

Add these under **Settings → Secrets and variables → Actions**, and back up `release.jks`:

| Secret | Value |
| --- | --- |
| `KEYSTORE_BASE64` | output of the `base64` command |
| `KEYSTORE_PASSWORD` | keystore password |
| `KEY_ALIAS` | `convene` |
| `KEY_PASSWORD` | key password |

### Patch day

1. Add the new art under `public/banner/` and any new icons.
2. Replace `data/Manifest/convene-manifest.json`.
3. Run `npm run check-manifest`, then push.

To change banners without a release, set the repository variable `MANIFEST_URL` to a URL that serves
`convene-manifest.json` and allows CORS.

---

Convene is a fan project and is not affiliated with Kuro Games. Game names and art belong to their owners.
