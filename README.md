# Convene (Android)

Pull tracking for Wuthering Waves, wrapped with Capacitor. Shizuku reads the game's `Client.log`.

## Before the first build

1. Copy `public/banner/` from the web repo into `public/banner/`. The build fails without it.
2. Push to `main`, or run **Actions → Android APK → Run workflow**.
3. Download the APK from the run's **Artifacts**.

## Signing

Without a key the workflow builds a debug APK, signed with a different key on every run, so a newer
build will not install over an older one (uninstalling deletes your pull data: export first).
Create a key once, in Termux (`pkg install openjdk-21`):

```sh
keytool -genkeypair -v -keystore release.jks -alias convene -keyalg RSA -keysize 2048 -validity 10000
base64 -w0 release.jks
```

Add these under **Settings → Secrets and variables → Actions → Secrets**, and back up `release.jks`:

| Secret | Value |
| --- | --- |
| `KEYSTORE_BASE64` | output of the `base64` command |
| `KEYSTORE_PASSWORD` | keystore password |
| `KEY_ALIAS` | `convene` |
| `KEY_PASSWORD` | key password |

## Patch day

1. Add the new art under `public/banner/` and any new icons.
2. Replace `data/Manifest/convene-manifest.json`.
3. `npm run check-manifest`, then push.

### Updating banners without a new APK (optional)

Set the repository **variable** `MANIFEST_URL` to a URL that serves `convene-manifest.json`. The host
must allow CORS. Art that is not in the APK is loaded from that host, using the paths in the manifest
(`/banner/...` resolves against the host root). New character or weapon icons still need a new APK.

## Using it

Install and start [Shizuku](https://shizuku.rikka.app/), open **Convene → History** in the game, then tap
**Import → Fetch pulls**. After permission is granted, the app also fetches on launch.

Only the global game package is supported. Pasting a link, uploading a `Client.log` and importing a
JSON file (Settings) still work without Shizuku.

## Local commands

`npm run dev` (browser), `npm test`, `npm run sync` (static export into the Android project).
