# @roamy/api

The **HTTP backend shell** for Roamy — the *only* package that holds a secret
(`OPENAI_API_KEY`) and the *only* one that calls an LLM. It wraps the pure
`@roamy/core` domain logic behind an Express 5 API:

- **`POST /api/plan`** — validate input → OpenAI Structured Outputs →
  re-validate → retry once → deterministic `buildItinerary` fallback.
- **`GET /health`** — liveness probe (`{ "status": "ok" }`).
- **`/api/itineraries/*`** — saved-itinerary CRUD, behind forced auth and
  strictly per-user isolated (see **Persistence** below).

Reasoning lives in OpenAI; the deterministic day-by-day logic lives in
`@roamy/core`. The key, the model name, and the port are all env-driven and
**never** hardcoded.

## Install

This package is a member of the Roamy npm-workspaces monorepo. Install from the
**repo root** (hoists `@roamy/core` and the api deps into the shared
`node_modules`):

```bash
npm install
```

## Environment

Copy the template and fill in your key — `.env` is git-ignored and must never be
committed (only `.env.example` is):

```bash
cp apps/api/.env.example apps/api/.env
```

| Variable         | Required | Default | Description |
| ---------------- | -------- | ------- | ----------- |
| `OPENAI_API_KEY` | yes      | —       | OpenAI key. **Server-only** — never ships to any client or MCP, never returned in a response. |
| `OPENAI_MODEL`   | yes      | —       | Structured-Outputs-capable model id. Env-driven; never hardcoded in source. |
| `PORT`           | no       | `3000`  | HTTP port to listen on. |
| `CORS_ORIGINS`   | no       | dev defaults | Comma-separated web/telegram origin allowlist. Unset → bounded dev defaults (localhost ports + `*.telegram.org`); never a wildcard. |
| `ROAMY_DB_PATH`  | no       | `./roamy.db` | sqlite file path for the persistence layer. **Not a secret** (a filesystem path, never a credential) — so it does *not* fail-fast and is *not* in the bundle-purity gate. See **Persistence**. |

The server **fail-fasts at boot** if `OPENAI_API_KEY` or `OPENAI_MODEL` is
missing, so a misconfigured server never silently starts.

## Run

```bash
# Dev loop (no build step, via tsx):
npm run dev -w @roamy/api

# Or build then start:
npm run build && npm run start -w @roamy/api
```

The api then listens on `http://localhost:${PORT}` (default `3000`).

## Endpoints

### `POST /api/plan`

Body = a core `ItineraryInput` (`{ destination, days, interests, pace }`).
Returns a schema-valid `Itinerary`:

```bash
curl -sS -X POST http://localhost:3000/api/plan \
  -H 'Content-Type: application/json' \
  -d '{"destination":"Kyoto","days":3,"interests":["food"],"pace":"relaxed"}'
```

Invalid input → `400 { "error": "Invalid input", "issues": [...] }`.

### `GET /health`

```bash
curl -sS http://localhost:3000/health   # -> { "status": "ok" }
```

## Behavior

`POST /api/plan` runs a robustness ladder so a generatable trip never `500`s:

1. Validate the request body against core's `ItineraryInput` schema (`400` if invalid).
2. Call OpenAI **Structured Outputs** for an `Itinerary`.
3. **Re-validate** the model output against core's `Itinerary` schema.
4. On invalid/failed output, **retry exactly once** (never more — cost/latency).
5. If still no valid result, fall back to the **deterministic `core.buildItinerary`**.

The response is always a schema-valid `Itinerary`. A bounded per-request timeout
(`504`) sits above the OpenAI client's own timeout, and a unified error
middleware returns a sanitized `{ "error": "Internal error" }` — never the key
or upstream body.

## Persistence

Saved itineraries (PLACE-02) are persisted by a small layer under
`apps/api/src/db/` — *not* a separate package. `@roamy/core` stays pure and is
**unchanged** by persistence; any Node built-in (`node:sqlite`, `node:crypto`)
is confined to `src/db/` and never leaks into core.

### Default storage — `node:sqlite`

The default storage engine is **`node:sqlite`** (`DatabaseSync`), Node's
**built-in** sqlite (Node ≥24; runtime is Node 26). This means:

- **Zero new npm dependency** — persistence ships on the standard library.
- **Zero external setup** — no DB server to install or run; a file appears on
  first boot.
- **Real, durable persistence** — data is written to a file and **survives a
  restart** (strictly better than the prior in-memory `Map`).

The database file path is `ROAMY_DB_PATH` (default `./roamy.db`). It is a
**non-secret** filesystem path (never a credential), so it does *not* fail-fast
at boot and is *not* in the bundle-purity gate. Tests use an in-memory db
(`":memory:"`) injected directly, never via this env var.

### How itineraries are stored

- Each itinerary is stored as a **JSON `TEXT` column** (`data`) on an
  `itineraries(id, user_id, data, created_at)` table, indexed by
  `(user_id, created_at DESC)`.
- `Itinerary.parse` (from `@roamy/core`) runs **on write AND on read** — an
  illegal input is rejected *before* it is written (route → `400`), and a
  tampered DB blob is rejected *on the way out* (`parse` throws). **The DB blob
  is never trusted.**

### Per-user isolation (the `/api/itineraries/*` endpoints)

All four endpoints sit **behind the `requireUser` guard** (an unauthenticated
request is rejected `401` before any handler runs) and are keyed by
`req.user.sub`:

- `POST /api/itineraries` — save; `201 { id, createdAt, itinerary }`. Illegal
  body → `400 { "error": "invalid_itinerary" }` (never `500`).
- `GET /api/itineraries` — list the caller's own itineraries, newest-first.
- `GET /api/itineraries/:id` — fetch one; another user's id or a missing id →
  `404 { "error": "not_found" }`.
- `DELETE /api/itineraries/:id` — delete one; `204` on success; missing /
  other-user / already-deleted → `404` (idempotent, uniform).

Every storage query carries the `id = ? AND user_id = ?` predicate, so
cross-user access (**IDOR**) is impossible by construction, and a non-existent
record and *another user's* record collapse to the **same `404`** — there is no
existence leak (never a `403`). `/api/plan` keeps **no** auth guard (the v1
anonymous flow is preserved).

### The `ItineraryRepository` seam

Storage is wrapped behind an `ItineraryRepository` interface
(`save` / `listByUser` / `getById` / `deleteById`). The repo is **dependency-
injected** into `buildApp(deps)` exactly like `openai` / `sessionSecret` — it is
never constructed inside `app.ts`. `index.ts` assembles the real node:sqlite
repo at boot: `openDb(env.ROAMY_DB_PATH)` → `createItineraryRepo(db)` →
`buildApp({ ..., itineraryRepo })`.

### Production-scale future swap — Postgres + Drizzle

The repository interface exists precisely so that a **Postgres + Drizzle**
backend is a drop-in swap at production scale: provide an alternative
`ItineraryRepository` implementation and set a `DATABASE_URL`, and **neither the
route layer nor `@roamy/core` changes**. `DATABASE_URL` would be a **server-only
secret** (a connection string carrying a password) — it is already in the
bundle-purity `FORBIDDEN_TOKENS` gate (with a colocated test proving the gate
fires), so the moment Postgres is adopted the connection string is protected
from ever being inlined into a client bundle.

### Why this deviates from the ROADMAP's Postgres default

The ROADMAP/research defaulted to Postgres + Drizzle; this phase ships
`node:sqlite` instead because (a) the autonomous build/test environment has **no
Postgres instance** to point at, (b) a local deploy gets **zero DB setup and
zero new npm dependency**, and (c) it is **real persistence** that survives a
restart — strictly better than the in-memory `Map` it replaces. The
`ItineraryRepository` seam keeps the Postgres swap a future, route-invisible
change.

## Security

`OPENAI_API_KEY` lives **only in this package**. It is never bundled into
mobile / web / telegram clients or the MCP server, never placed in an MCP
`structuredContent` / `_meta`, and never returned in any HTTP response, log line,
or error body. CORS is a bounded env-driven allowlist (no wildcard,
`credentials:false`).

## Test

```bash
npm test               # from the repo root (vitest run, whole monorepo)
# or just this package's suites:
npx vitest run apps/api/test
```

The suite injects a **mocked OpenAI client** (dependency-injected `buildApp(deps)`
factory) and asserts the full `/api/plan` ladder, `/health`, CORS, timeout, and
sanitized errors — with **zero real OpenAI calls and no key required**.
