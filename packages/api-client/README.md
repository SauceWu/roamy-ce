# @roamy/api-client

The **single shared client tier** for Roamy — a pure-TypeScript network layer
plus a pure view-model, consumed by the unified RNW app (`apps/app`) and the
Phase-5 Telegram shell. The `/api/plan` call and the itinerary formatting are
written **once** here so no client ever reimplements them.

This package imports `@roamy/core` for **types only** (`import type`) and reaches
the backend purely over HTTP — so no core runtime (zod), no `openai`, and no
`axios` are ever bundled into a client. `fetch` is global on every target
(Node 22+, React Native, browsers), so this package has **zero third-party
runtime dependencies** beyond core's types.

## Install

This package is a member of the Roamy npm-workspaces monorepo. Install from the
**repo root** (hoists `@roamy/core` and links the workspace packages):

```bash
npm install
```

Then build it (consumes core's compiled `dist`):

```bash
npm run build -w @roamy/core        # build the dependency first
npm run build -w @roamy/api-client  # tsc -b
```

Consumers import from the package barrel:

```ts
import { planItinerary, typeMeta, formatDuration, ApiError } from "@roamy/api-client";
```

## Environment

| Variable              | Required | Default | Description |
| --------------------- | -------- | ------- | ----------- |
| `EXPO_PUBLIC_API_URL` | yes (Expo shells) | — | The **non-secret** api base URL for **Expo shells** (the app); inlined at build by Expo. **Never** put a secret behind an `EXPO_PUBLIC_*` var. |
| `ROAMY_API_URL`       | yes (Node shells) | — | The **non-secret** api base URL for **Node shells** with no Expo prefix (e.g. Telegram). Used as the fallback by `resolveBaseUrl()` when `EXPO_PUBLIC_API_URL` is unset. |

`resolveBaseUrl()` reads `EXPO_PUBLIC_API_URL` first, then falls back to
`ROAMY_API_URL`, and throws if neither is set.

Base-URL guidance:

- **Simulator / web dev:** `EXPO_PUBLIC_API_URL=http://localhost:3000`
- **Real device:** `localhost` is the phone itself — use the laptop's LAN IP
  (`http://192.168.x.x:3000`) **or an HTTPS tunnel**. iOS blocks cleartext HTTP
  by default (ATS), so prefer an HTTPS tunnel for real-device testing.
- **Never** `localhost` on a physical device — the request will fail.

## Usage

### `planItinerary(input, config)`

POSTs an `ItineraryInput` to `{baseUrl}/api/plan` and returns the schema-valid
`Itinerary` the api guarantees on `200`:

```ts
import { planItinerary, resolveBaseUrl, ApiError } from "@roamy/api-client";
import type { ItineraryInputT, ItineraryT } from "@roamy/core";

const input: ItineraryInputT = {
  destination: "Kyoto",
  days: 3,
  interests: ["food", "sight"],
  pace: "relaxed",
};

try {
  const itinerary: ItineraryT = await planItinerary(input, {
    baseUrl: resolveBaseUrl(),       // reads EXPO_PUBLIC_API_URL
    // signal: controller.signal,    // optional AbortSignal
    // getAuthHeader: () => ({ ... }) // optional v2 auth seam (no-op when absent)
  });
} catch (e) {
  if (e instanceof ApiError) {
    // e.kind: "invalid_input" (400) | "server_error" (non-2xx) | "network"
  }
}
```

`ApiError` is the only error thrown. Discriminate on `.kind`:

| `kind`          | When                                   | `.detail`                      |
| --------------- | -------------------------------------- | ------------------------------ |
| `invalid_input` | HTTP `400` (api rejected the input)    | the `{ error, issues }` body   |
| `server_error`  | any other non-2xx response             | `{ status }`                   |
| `network`       | `fetch` itself rejected (offline/abort)| the underlying error           |

### View-model (pure, render-ready)

Format once, render on every target — no RN/Expo imports, fully unit-tested:

| Export                | Purpose |
| --------------------- | ------- |
| `typeMeta`            | `Record<PlaceTypeT, { hue, iconName, label }>` — per-type timeline hue (from `04-UI-SPEC.md`), Lucide icon name, and zh label, for all 7 place types. |
| `formatDuration(min)` | `null`→`null`, `45`→`"45m"`, `90`→`"1.5h"`, `120`→`"2h"`. |
| `priceLabel(price)`   | The price level string or `null`. |
| `groupByDay(itin)`    | The itinerary's days, stable-sorted ascending by `day`. |
| `mapsDeeplink(item)`  | Google Maps search URL: `mapsQuery` → `lat,lng` → `null` (powers "导航"). |

## Security

**Zero secrets in this package.** There is no `OPENAI_API_KEY`, no `openai`
dependency, and no other secret here — the only secret stays server-side in
`@roamy/api`. The only configuration that crosses into a client bundle is the
**non-secret** `EXPO_PUBLIC_API_URL` base URL. The client never trusts itself for
validation: the api re-validates `ItineraryInput` server-side and is the
authority (`400` on bad input). Core is imported **types only** so no runtime
core logic is ever shipped to a client.

## Test

The package is pure TypeScript, so its suites run on the repo's existing
**vitest** (no React Native runtime needed):

```bash
npm test                              # from the repo root (whole monorepo)
# or just this package:
npx vitest run packages/api-client
```

`client.test.ts` mocks global `fetch` (no real network — asserts `200`→`Itinerary`,
`400`→`ApiError("invalid_input")`, `500`→`ApiError("server_error")`, reject→`network`);
`view-model.test.ts` asserts the hues, formatters, grouping, and maps deeplink.
