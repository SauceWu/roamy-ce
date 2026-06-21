# @roamy/telegram

The **Telegram Mini App shell** for Roamy. A Mini App is just a normal web page
that the Telegram client loads (inside its webview) from **your** HTTPS URL — so
this package ships **no new UI**. It reuses the Phase 4 `@roamy/app` web export
**verbatim** as the full UI, reuses `@roamy/api-client` for the network layer,
and imports `@roamy/core` **types only**. On top of that it layers one thin,
typed adapter:

- loads the official `telegram-web-app.js` runtime (gives `window.Telegram.WebApp`),
- calls `ready()` / `expand()`, maps Telegram's `colorScheme` / `themeParams`,
  and wires the `BackButton` / `MainButton`,
- carries the **raw** `tg.initData` query string as
  `Authorization: tma <raw>` into api-client's existing `getAuthHeader` seam.

Zero new UI, zero `@roamy/core` change, zero network-layer duplication, and
**zero secrets** in the client bundle. The bot token and the `initData`
HMAC-SHA256 verification both live **server-side** in `@roamy/api` (Plan 01).

## What it is — and what it is NOT

- The hosted output is a copy of `apps/app/dist` (the Expo RNW web build) with
  `telegram-web-app.js` + the adapter bootstrap injected at the **start of
  `<head>`**, before any app JS. No UI source is copied or forked.
- The client only **transports** the raw `initData` — it never validates it and
  never holds a bot token or any secret. The `TELEGRAM_BOT_TOKEN` secret and the
  HMAC verification are server-side only (`@roamy/api` auth seam). The
  bundle-purity gate (`npm run check:purity`) scans the hosted output for
  `TELEGRAM_BOT_TOKEN` (and `openai` / `sk-` / `zod` runtime) and fails on any.

## Install

This package is a member of the Roamy npm-workspaces monorepo. Install from the
**repo root** (hoists `@roamy/api-client` and the rest into the shared
`node_modules`):

```bash
npm install
```

## Build (reuses the app web export)

The Telegram hosted output is the Phase 4 web build plus the injected runtime +
adapter. Build it in two steps — first export the app web build, then run the
telegram build which copies that `dist` and injects the scripts:

```bash
# 1. Produce the canonical web UI (apps/app/dist: index.html + JS bundle):
npm run export:web -w @roamy/app

# 2. Reuse it + inject telegram-web-app.js & the adapter bootstrap -> dist-web:
npm run build -w @roamy/telegram
```

The result is `packages/telegram/dist-web/` (a git-ignored build artifact,
reproduced on demand) — a static site ready to host over HTTPS.

```bash
# Prove the hosted output ships no secret / no openai / no zod runtime:
npm run check:purity -w @roamy/telegram
```

## Run / host (ngrok HTTPS)

A Mini App URL **must be public HTTPS** — Telegram's client loads it remotely and
**cannot reach `http://localhost`**. For local testing, expose both the hosted
static output **and** the `@roamy/api` backend over HTTPS (e.g. with ngrok):

1. Run the api: `npm run dev -w @roamy/api` (default `http://localhost:3000`).
2. Serve `packages/telegram/dist-web` as a static site on a local port.
3. Open one HTTPS tunnel for the static site and one for the api (two ngrok
   tunnels, or a single reverse proxy):

   ```bash
   ngrok http 3000          # -> https://<api>.ngrok-free.app   (the api)
   ngrok http <static-port> # -> https://<app>.ngrok-free.app   (dist-web)
   ```

4. Set the client base URL to the **api's** ngrok HTTPS origin (not localhost) —
   see `EXPO_PUBLIC_API_URL` below — and rebuild if needed.
5. Add the **static site's** ngrok HTTPS domain to the api's `CORS_ORIGINS`
   (bounded, no wildcard) — see below.

> The app web export uses root-absolute asset paths (`/_expo/...`), so the
> static output must be hosted at the **domain root** (not a sub-path) or assets
> 404 and the webview shows a blank screen.

## Environment variables

### Server side — `@roamy/api` (`apps/api/.env`)

These are read by the api, **never** by this client package.

| Variable             | Required | Default | Description |
| -------------------- | -------- | ------- | ----------- |
| `TELEGRAM_BOT_TOKEN` | yes      | —       | BotFather bot token. **SERVER-ONLY secret** used to verify Mini App `initData` (HMAC-SHA256) in the auth seam. Like `OPENAI_API_KEY` it lives only in `@roamy/api`, must **never** carry an `EXPO_PUBLIC_` prefix, never enter any client bundle, and never appear in a response / log / error body. The api fail-fasts at boot if it is missing. |
| `CORS_ORIGINS`       | no       | dev defaults | Comma-separated, bounded origin allowlist. **You MUST add your Mini App's HTTPS hosting domain** (the ngrok / deployment domain serving `dist-web`) here — bounded, no wildcard. The `*.telegram.org` dev default does **not** cover the Mini App's origin (see below). |

**CORS correction (important):** a Mini App is a normal web page Telegram loads
from **your** hosting URL, so its request `Origin` is **your HTTPS hosting
domain** (e.g. the ngrok tunnel or your deployment domain), **NOT**
`telegram.org`. Allowing `*.telegram.org` does **not** allowlist the Mini App.
Add the hosting domain to `CORS_ORIGINS` explicitly, e.g.:

```bash
CORS_ORIGINS=https://<app>.ngrok-free.app
```

### Client side — the hosted `dist-web`

| Variable                            | Required | Default | Description |
| ----------------------------------- | -------- | ------- | ----------- |
| `EXPO_PUBLIC_API_URL` / `ROAMY_API_URL` | yes  | —       | **Non-secret** base URL of `@roamy/api`. Inlined into the web build at export time, so it must NEVER carry a secret. Set it to the api's **ngrok HTTPS** origin (e.g. `https://<api>.ngrok-free.app`) — **not** `http://localhost`, which the Telegram webview cannot reach. |

The client holds **zero secrets**: the only client config is this non-secret api
base URL.

## BotFather: register the Mini App

1. In Telegram open **@BotFather** → `/newbot` → follow the prompts to create a
   bot and copy its **token**. Put that token in `apps/api/.env` as
   `TELEGRAM_BOT_TOKEN` (server-only — it never goes near any client).
2. Register the Mini App URL (the static site's HTTPS / ngrok domain) with one of:
   - `/newapp` → select your bot → provide the **HTTPS** Mini App URL, or
   - **Menu Button**: `/mybots` → your bot → *Bot Settings* → *Menu Button* →
     set the **HTTPS** URL.
3. Open the bot in a real Telegram client and launch the Mini App. The webview
   loads your `dist-web`, Telegram injects `window.Telegram.WebApp`, and the
   adapter wires theme + buttons and forwards `initData` to the api.

## Security

- **Bot token is server-only.** `TELEGRAM_BOT_TOKEN` lives only in `@roamy/api`'s
  env, never in this package, never `EXPO_PUBLIC_`, never in the bundle, response,
  log, or error body. The bundle-purity gate scans `dist-web` for it.
- **`initData` HMAC is verified server-side only.** The client transports the
  **raw** `tg.initData` (never `initDataUnsafe`) as `Authorization: tma <raw>`;
  the api's auth seam verifies it with HMAC-SHA256 (`crypto.timingSafeEqual`,
  `auth_date` freshness window) before allowing `/api/plan`. Invalid or missing
  `initData` → `401`.
- **CORS is a bounded allowlist.** The api allows only the explicitly listed
  hosting origin(s) — no wildcard, `credentials:false`.
- **Client holds zero secrets** — only the non-secret api base URL.
