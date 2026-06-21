# @roamy/core

The single, deterministic **domain contract** for Roamy. `@roamy/core` is a pure,
host-agnostic TypeScript library: it defines the travel-planning data model (zod
schemas + inferred types) and the deterministic behavior (`searchPlaces`,
`buildItinerary`) that **every shell reuses** — the api, the MCP server, and the
mobile/web/telegram clients. Core is written **once** here and never reimplemented
in a shell; that reuse is the entire architectural reason the project uses
TypeScript.

## Purity guarantee

Core depends on **`zod` only**. It imports **no** UI, network, host framework, LLM
SDK, or Node built-ins (`fs`, `http`, `process`, `fetch`). This is enforced by a
purity-guard test (CORE-07) and is what makes the same compiled output safe to
consume from Node (api), the MCP server, and a Metro/React Native bundle alike.

Determinism is load-bearing: `searchPlaces` and `buildItinerary` use no
`Math.random` and no `Date.now`, so identical inputs always yield deeply-equal
output. The MCP server returns `buildItinerary`'s result directly (no LLM above
it), and the api uses it as the deterministic fallback — both rely on this.

## No secrets / no env vars

`@roamy/core` holds **no secrets and reads no environment variables**. There is
nothing to configure to use it. Secrets (`OPENAI_API_KEY`, the OpenAI model name,
Telegram tokens) live only in server shells, never in core, the MCP payload, or any
client bundle.

## Exports

Naming convention: the **bare** identifier is the zod **schema** (e.g. `Place`); the
`T`-suffixed identifier is the inferred **type** (e.g. `PlaceT`).

| Export | Kind | Purpose |
|--------|------|---------|
| `Place` / `PlaceT` | schema + type | a single place (id, name, type, address, lat/lng, priceLevel, durationMin) |
| `ItineraryInput` / `ItineraryInputT` | schema + type | request shape (destination, days, interests, pace) |
| `Itinerary` / `ItineraryT` | schema + type | a day-by-day itinerary; OpenAI-strict-compatible |
| `ItineraryDay`, `ItineraryItem` (+ `…T`) | schema + type | nested itinerary structures |
| `PlaceType`, `PriceLevel`, `Pace` (+ `…T`) | enum schema + type | closed category / price / pace enums |
| `searchPlaces(query, opts?)` | function | pure deterministic mock `Place[]` source; `opts.deps.source` injects a real provider from a shell (network stays OUTSIDE core) |
| `buildItinerary(input, places?)` | function | real deterministic pace-aware day-by-day scheduler; always `Itinerary.parse()`-valid |

### Itinerary schema is OpenAI-strict-compatible

The `Itinerary` schema is designed so `z.toJSONSchema(Itinerary)` yields a JSON
Schema OpenAI strict Structured Outputs will accept: optional fields use
`.nullable()` (never `.optional()`), no `.default()`, no `.passthrough()`, and every
object is closed. The actual zod→JSON-Schema conversion lives in the api (Phase 3),
not here — core stays free of any LLM coupling.

## Consumption model (types-first `exports`)

Core ships **compiled `dist/`** (`.js` + `.d.ts`) and a `package.json` `exports`
map with the **`types` condition listed first** (required so Metro SDK 53+ and
TypeScript resolve types correctly). Consume it by the package specifier
`@roamy/core`, never by a relative path into `packages/core/src`.

- **Runtime hosts** (`@roamy/api`, `@roamy/mcp-server`) import core's **runtime** and
  call `searchPlaces` / `buildItinerary` directly.
- **Client shells** (`@roamy/mobile`, `@roamy/web`, `@roamy/telegram`) import core's
  **TYPES ONLY** and reach behavior over HTTP via the api — they never bundle core's
  runtime. This avoids the hardest Metro/bundler coupling.

```ts
// runtime host (api / mcp-server)
import { searchPlaces, buildItinerary, Itinerary } from "@roamy/core";

const input = { destination: "Kyoto", days: 3, interests: ["food", "temples"], pace: "balanced" } as const;
const itinerary = buildItinerary(input, searchPlaces(input.destination, { interests: input.interests }));
Itinerary.parse(itinerary); // always valid

// client shell — TYPES ONLY (behavior arrives as JSON over HTTP)
import type { ItineraryT } from "@roamy/core";
function renderDayCount(it: ItineraryT): number { return it.days.length; }
```

## Install

This package is a member of the Roamy npm-workspaces monorepo. Install from the
**workspace root**, which hoists `@roamy/core` into the shared `node_modules`:

```bash
npm install
```

## Build

Core compiles to `dist/` via TypeScript project references:

```bash
npm run build          # from the repo root (tsc -b across the workspace)
# or, for just this package:
npx tsc -b packages/core
```

## Test

```bash
npm test               # from the repo root (vitest run, all Phase 1 suites)
```

## Cross-host proof (tri-host smoke)

The repo-root `smoke/` harness imports `@roamy/core` from three host styles — a
Node/api-style runtime import, an MCP-style runtime import, and a bundler/client-
style **type-only** import — each resolving core through its compiled `dist/` and
types-first `exports` map. `packages/core/test/tri-host-smoke.test.ts` drives all
three (runs the two runtime hosts and typechecks the harness) so `npm test` proves
cross-host packaging end-to-end (PITFALLS 6, the "works in api but not mcp/Metro"
class of failures).
