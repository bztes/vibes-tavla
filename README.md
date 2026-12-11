# Tavla

A small, vibe-coded home dashboard for a wall tablet or a browser. Integrations (weather, calendars, timers and alarms, photos, music, internet radio, smart home devices and more) are added in the app.

> [!WARNING]
> A private fun project. Put it behind https (e.g. Caddy) before exposing it to the internet.

## Setup

The image is `ghcr.io/bztes/vibes-tavla` (amd64, arm64), tagged `latest`, `X.Y.Z` and `X.Y`.

With Docker Compose:

```sh
mkdir tavla && cd tavla
curl -fsSLO https://raw.githubusercontent.com/bztes/vibes-tavla/main/compose.yaml
curl -fsSL https://raw.githubusercontent.com/bztes/vibes-tavla/main/.env.example -o .env
docker compose up -d
```

Or with plain Docker:

```sh
docker run -d --name tavla --restart unless-stopped \
  -p 3000:3000 -v ./data:/data \
  -e ORIGIN=http://<server>:3000 \
  ghcr.io/bztes/vibes-tavla:latest
```

Open `http://<server>:3000` and create the first account. Settings and integrations are configured in the app, behind a PIN.

| Variable (`.env`) | Description                                                                         |
| ----------------- | ----------------------------------------------------------------------------------- |
| `ORIGIN`          | Only for plain http: the URL the app is opened with, otherwise forms fail with 403. |
| `DATA_DIR`        | Host path of the database (`app.db`). Default `./data`.                             |
| `PORT`            | Host port of the web UI. Default `3000`.                                            |

To play music and photos on a TV, radio or speaker (DLNA receiver), the server has to see its network: [compose.yaml](compose.yaml) runs the container with `network_mode: host` for that. With `docker run -p …`, enter the receiver's address in its settings by hand.

Update:

```sh
docker compose pull && docker compose up -d
```

## Android tablet app

A kiosk app that shows Tavla full screen, keeps the display on and turns the backlight off after the screen-off timeout (Settings → Screen); a touch turns it on again.

Install it from Settings → Appearance (download link and QR code) or from `http://<server>:3000/tavla.apk`. On first start it asks for the server address; five quick taps in the top right corner open its settings, where it can be set as the home app.

Building and signing the app: see [CONTRIBUTING.md](CONTRIBUTING.md#android-app).

## Contributing

See [CONTRIBUTING.md](CONTRIBUTING.md).

## License

[AGPL-3.0-or-later](LICENSE)
