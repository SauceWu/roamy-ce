# @roamy/app

The **one unified client** for Roamy — a single Expo SDK 56 + React Native Web
codebase that builds to **iOS, Android, and web (H5)** from the same source. It
fulfils **both** the mobile (`MOB-*`) and web (`WEB-*`) requirements; there is no
separate `@roamy/mobile` or `@roamy/web` package. The Telegram shell (Phase 5)
reuses this app's **web build** — no fork.

The app renders the locked `04-UI-SPEC.md` design (warm-neutral canvas, coral
accent, photo-forward day-by-day timeline, bottom tab + center FAB, platform-
adaptive glass chrome, skeleton/empty/error states) over the Phase 3
`POST /api/plan` contract.

## What it is — and what it is NOT

- It imports `@roamy/core` **TYPES only** (`import type`). No core runtime, no
  `zod`, and **no `openai` dependency** ever enter the bundle — all behaviour
  (LLM, retry, fallback) lives server-side in `@roamy/api` and is reached over
  HTTP via `@roamy/api-client`. The bundle-purity gate (`npm run check:purity`)
  enforces this against the actual web export (MOB-05, WEB-01).
- It holds **zero secrets**. The only client config is the non-secret api base
  URL (`EXPO_PUBLIC_API_URL`). No `OPENAI_API_KEY`, no tokens, ever.

## Install

This package is a member of the Roamy npm-workspaces monorepo. Install from the
**repo root** (hoists `@roamy/core`, `@roamy/api-client`, and the Expo deps into
the shared `node_modules`):

```bash
npm install
```

**Node floor: 22.13.x** (Expo SDK 56 requirement; pinned in `.nvmrc`). The local
box may run a newer Node for dev, but CI/teammates should use 22.13+.

After adding any `expo-*` / `react-native-*` / `@expo-google-fonts/*` dependency,
always use `npx expo install <pkg>` (never bare `npm install`) so the version
matches SDK 56, then run `npx expo-doctor`.

## Environment

Copy the template — `.env` is git-ignored; only `.env.example` is committed:

```bash
cp apps/app/.env.example apps/app/.env
```

| Variable              | Required | Default | Description |
| --------------------- | -------- | ------- | ----------- |
| `EXPO_PUBLIC_API_URL` | yes      | —       | **Non-secret** base URL of `@roamy/api`. Inlined into the shipped JS at build time, so it must NEVER carry a secret. |

Device guidance for `EXPO_PUBLIC_API_URL`:

- **Simulator / web dev:** `http://localhost:3000` (the laptop's own localhost).
  This origin is already in the api's dev CORS allowlist — no api change needed.
- **Real physical device:** `localhost` is the phone itself and will fail. Use
  the laptop's LAN IP (`http://192.168.x.x:3000`, dev only) or — preferred,
  since iOS ATS blocks cleartext HTTP — an HTTPS tunnel
  (`https://your-tunnel.ngrok.app`).

## Run

```bash
# Native (iOS / Android via simulator, device, or Expo Go):
npx expo start              # then press i / a, or scan the QR

# Web (H5) dev server (origin http://localhost:8081 — already CORS-allowed):
npx expo start --web        # or: npm run web -w @roamy/app

# Static H5 export (the build the Telegram shell reuses in Phase 5):
npm run export:web -w @roamy/app   # -> apps/app/dist (index.html + JS bundle)
```

Make sure `@roamy/api` is running (`npm run dev -w @roamy/api`) and
`EXPO_PUBLIC_API_URL` points at it before generating an itinerary.

## Bundle purity (security gate)

The exported web bundle is world-readable JS. Two scripts prove it ships no
secret / no `openai` / no core `zod` runtime:

```bash
npm run export:web -w @roamy/app    # produce apps/app/dist
npm run check:purity -w @roamy/app  # scan dist for forbidden tokens; non-zero if found
npm run test:purity  -w @roamy/app  # self-test: feeding `openai` to the gate must fail it
```

`check:purity` is the real gate over the export; `test:purity` proves the gate is
not a trivially-passing no-op (a fixture containing `openai`/`sk-`/`zod` must make
it exit non-zero, while a clean fixture exits zero).

## Test

```bash
npm test -w @roamy/app   # jest-expo component suite (form / states / chrome)
```

The pure network + view-model layer is tested separately in `@roamy/api-client`
(vitest). This app's tests never make a real network or OpenAI call.

## 地图深链 (MOB-MAP-01)

行程页提供两个「在地图打开」入口，都是**免费**的 Google Maps 搜索深链——不引入任何地图
库 / 地图 SDK，不需要任何地图 API key：

- **per-place 导航**（`PlaceCard`）：URL 由共享 `@roamy/api-client` 的
  `mapsDeeplink(item)` 构建（`mapsQuery → lat,lng → null`）。
- **per-day 本日「在地图打开」**（`TimelineRail` day 表头）：URL 由共享
  `mapsDayDeeplink(day, destination)` 构建（destination 前置 + 当天各地点名拼成一条
  搜索 query）。

URL 一律在共享 view-model 里构建（shell 不重拼），shell 只用 `expo-linking` 的
`Linking.openURL(...)` 打开——**mobile 唤起原生地图 App，web/telegram 在浏览器开新标签**
（同一 RNW web 构建继承，不为 telegram/web 重建任何东西）。当 `mapsDeeplink` /
`mapsDayDeeplink` 返回 `null`（无任何可用地点名）时，对应按钮**不渲染**，绝不产生坏链
或空 `openURL` 调用。

**无地图库、无地图 API key、`@roamy/core` 未改动**——bundle-purity gate 仍绿。

### 已知待办：SF-04（resolveBaseUrl 的轻微分层味）

`@roamy/api-client` 的 `resolveBaseUrl()` 直接读 `EXPO_PUBLIC_API_URL`（带 `ROAMY_API_URL`
回退），把「Expo 客户端环境约定」混进了本应 shell-agnostic 的共享网络层。本相位**未改动**
——无法在不牵动各 shell（app / telegram）的前提下干净修复，且既有 `ROAMY_API_URL` 回退仍
工作。列为已知待办，留待后续统一注入 baseUrl 的重构。

## Security

No secret of any kind lives in this package. `EXPO_PUBLIC_API_URL` is the only
config and is non-secret by definition. The app has **no `openai` dependency**,
imports `@roamy/core` **types only**, and reaches all itinerary behaviour over
HTTP. The bundle-purity gate fails the build if a secret / `openai` / `zod`
runtime ever appears in the web export.
