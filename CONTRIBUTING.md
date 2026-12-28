# Contributing

## Architecture

One SvelteKit (adapter-node) process with a SQLite database (`app.db`). The browser never talks to the services: remote functions and the `/media` proxy add the credentials on the server. A connection keeps its data in the `state` JSON of its row, not in tables of its own.

## Development

Node.js 26+ and pnpm (via corepack, which Node.js no longer bundles):

```sh
npm install -g corepack && corepack enable
pnpm install
cp .env.example .env
pnpm dev     # http://localhost:5173, database in ./data
```

```sh
pnpm check   # svelte-check / typescript
pnpm lint    # prettier + eslint
pnpm format  # fix formatting
pnpm test    # unit tests
```

After changing [schema.ts](src/lib/server/db/schema.ts), run `pnpm db:generate`. Migrations in [drizzle/](drizzle/) are applied on server start.

## Commits and releases

- [Conventional Commits](https://www.conventionalcommits.org/); user-facing changes get a one-line changeset (`pnpm changeset`).
- CI runs check, lint, tests and a test build of the image on every push and pull request.
- A push to `main` opens a `chore: release` PR. Merging it bumps the version, updates [CHANGELOG.md](CHANGELOG.md), tags `vX.Y.Z` and publishes the image to `ghcr.io/bztes/vibes-tavla`.

## Android app

[android/](android/) holds the kiosk app; the Docker image builds it and serves it at `/tavla.apk`. To build it yourself (JDK 17+, Android SDK via `ANDROID_HOME` or `android/local.properties`):

```sh
cd android && ./gradlew assembleRelease
adb install app/build/outputs/apk/release/app-release.apk
```

### Signing key

Android installs an update only if it is signed with the same key as the installed app. Without a key each build gets a new debug key.

1. Create the key once, outside the repo. Only the password matters; the name prompts can be anything (they are readable in the APK).

   ```sh
   keytool -genkeypair -keystore ~/tavla.jks -alias tavla -keyalg RSA -keysize 4096 -validity 36500
   ```

2. Back up `tavla.jks` and its password. A new key means uninstalling the app on every device.
3. Hand it to the build:
   - Release workflow: repository secrets
     ```sh
     base64 -w0 ~/tavla.jks | gh secret set ANDROID_KEYSTORE_BASE64
     gh secret set ANDROID_KEYSTORE_PASSWORD
     ```
   - `docker build`: `--secret id=android_keystore,src=tavla.jks --secret id=android_keystore_password,env=PASSWORD`
   - Gradle: `android/keystore.properties` with `storeFile` and `storePassword`

Docker does not cache-bust on new secrets: build once without cache after adding them. Check with `apksigner verify --print-certs tavla.apk`; the fingerprint must stay the same.

## Code map

- [src/hooks.server.ts](src/hooks.server.ts): login stages, public routes, PIN for the settings
- [src/lib/server/](src/lib/server/): sessions (`login.ts`, `auth.ts`), devices and their per-user settings (`device.ts`), two-factor login (`totp.ts`)
- [src/lib/integrations/](src/lib/integrations/): one folder per integration: `index.ts` registers it (`Settings`, `View`, `Tile` …), `<integration>.remote.ts` serves its data and settings, `index.server.ts` its media
- [src/lib/server/integrations/](src/lib/server/integrations/): what the integrations share on the server: HTTP helpers, `state.ts` for their stored data
- [src/lib/audio/](src/lib/audio/): the tablet's audio: one source at a time, played on this tablet or a target of the output service ([src/lib/services/output/](src/lib/services/output/))
- [src/lib/remote/](src/lib/remote/): remote functions (`query` / `form` / `command`) that are not an integration's
- [src/routes/media/](src/routes/media/): media proxy (range requests, credentials stay on the server)
- [src/lib/components/dash/](src/lib/components/dash/): home and ambient screen, PIN screen
- [src/lib/components/ui/](src/lib/components/ui/): UI components, styled with tailwind-variants
