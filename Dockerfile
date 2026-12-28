# syntax=docker/dockerfile:1
# Shared Dockerfile layout of the vibes projects: keep it in sync across them.

ARG NODE_IMAGE=node:26-bookworm-slim

# Runs natively on the runner: the output is platform-independent JS, and vite's
# native binaries crash with SIGILL (exit 132) under QEMU arm64 emulation.
# --platform must be on an image, not a stage: a stage reference keeps the target platform.
FROM --platform=$BUILDPLATFORM ${NODE_IMAGE} AS build
# Corepack runs pnpm (version from package.json `packageManager`); install it fresh rather than relying on the bundled one.
RUN npm install -g corepack && corepack enable
ENV COREPACK_ENABLE_DOWNLOAD_PROMPT=0
WORKDIR /app
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml .npmrc* ./
RUN pnpm install --frozen-lockfile
COPY . .
RUN pnpm build

# The Android app (android/), served at /tavla.apk. An APK is platform-independent and the
# SDK build tools are x86_64/arm64 Linux binaries, so this also runs natively on the runner.
# Signing key: build secrets `android_keystore` (the keystore file) and `android_keystore_password`
# (key alias `tavla`). Without them the APK is signed with a throwaway debug key, which Android
# will not install as an update over an app signed with another key.
# Secrets are not part of the layer cache key: after adding or changing them, rebuild without cache.
FROM --platform=$BUILDPLATFORM eclipse-temurin:21-jdk AS android
ARG ANDROID_CMDLINE_TOOLS=13114758
ENV ANDROID_HOME=/opt/android-sdk
# Accepted licenses let Gradle download the build tools the Android plugin wants.
RUN apt-get update && apt-get install -y --no-install-recommends curl unzip && rm -rf /var/lib/apt/lists/* \
	&& curl -fsSL -o /tmp/tools.zip "https://dl.google.com/android/repository/commandlinetools-linux-${ANDROID_CMDLINE_TOOLS}_latest.zip" \
	&& mkdir -p "$ANDROID_HOME/cmdline-tools" && unzip -q /tmp/tools.zip -d "$ANDROID_HOME/cmdline-tools" \
	&& mv "$ANDROID_HOME/cmdline-tools/cmdline-tools" "$ANDROID_HOME/cmdline-tools/latest" && rm /tmp/tools.zip \
	&& yes | "$ANDROID_HOME/cmdline-tools/latest/bin/sdkmanager" --licenses >/dev/null \
	&& "$ANDROID_HOME/cmdline-tools/latest/bin/sdkmanager" "platforms;android-36" >/dev/null
WORKDIR /src
COPY android/gradlew android/gradlew
COPY android/gradle android/gradle
RUN --mount=type=cache,target=/root/.gradle cd android && ./gradlew --version --no-daemon >/dev/null
COPY package.json ./
COPY android android
RUN --mount=type=cache,target=/root/.gradle \
	--mount=type=secret,id=android_keystore,target=/run/secrets/android_keystore \
	--mount=type=secret,id=android_keystore_password,env=TAVLA_KEYSTORE_PASSWORD \
	cd android \
	&& if [ -s /run/secrets/android_keystore ]; then export TAVLA_KEYSTORE_FILE=/run/secrets/android_keystore; fi \
	&& ./gradlew assembleRelease --no-daemon \
	&& mkdir /out && cp app/build/outputs/apk/release/app-release.apk app/build/outputs/apk/release/output-metadata.json /out/

# Dependencies for the target platform: native packages (libsql) ship per-platform binaries.
# Only `dependencies`: adapter-node bundles everything else into the build output.
FROM ${NODE_IMAGE} AS deps
RUN npm install -g corepack && corepack enable
ENV COREPACK_ENABLE_DOWNLOAD_PROMPT=0
WORKDIR /app
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml .npmrc* ./
RUN pnpm install --frozen-lockfile --prod

FROM ${NODE_IMAGE}
WORKDIR /app
RUN apt-get update && apt-get install -y --no-install-recommends tini && rm -rf /var/lib/apt/lists/*
COPY --from=build /app/package.json ./
COPY --from=deps /app/node_modules ./node_modules
COPY --from=build /app/build ./build
# Migrations are applied on server start.
COPY --from=build /app/drizzle ./drizzle
# output-metadata.json next to the APK holds its versionCode (src/lib/server/android.ts)
COPY --from=android /out/app-release.apk ./tavla.apk
COPY --from=android /out/output-metadata.json ./output-metadata.json

# SHUTDOWN_TIMEOUT: tablets keep /events open, so close them before `docker stop` kills the server (10 s).
ENV NODE_ENV=production \
	HOST=0.0.0.0 \
	PORT=3000 \
	SHUTDOWN_TIMEOUT=5 \
	PROTOCOL_HEADER=x-forwarded-proto \
	DATA_DIR=/data \
	APK_PATH=/app/tavla.apk
VOLUME /data
EXPOSE 3000
# Polls /health (src/routes/health/+server.ts); node, as the slim image has neither curl nor wget.
HEALTHCHECK --interval=30s --timeout=5s --start-period=30s --retries=3 \
	CMD node -e "fetch('http://127.0.0.1:'+(process.env.PORT||3000)+'/health').then(r=>process.exit(r.ok?0:1),()=>process.exit(1))"

ENTRYPOINT ["/usr/bin/tini", "--"]
CMD ["node", "build"]
