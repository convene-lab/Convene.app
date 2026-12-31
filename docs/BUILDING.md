# Building Convene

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
