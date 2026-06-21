# @roamy/mcp-server

A **ChatGPT MCP Apps connector** that exposes the pure `@roamy/core` domain logic
as two read-only MCP tools plus one inline widget:

- **`search_places`** — deterministic place search over built-in mock data.
- **`build_itinerary`** — deterministic day-by-day itinerary from
  destination / days / interests / pace.
- **itinerary-card widget** (`ui://roamy/itinerary-card.html`) — a single-purpose
  HTML card the host renders for `build_itinerary`'s output.

Reasoning stays in the **host ChatGPT**; the tools only call `@roamy/core`
directly. This package holds **ZERO secrets**, makes **ZERO network calls**, and
has **NO `openai` dependency**. Both tools are read-only and idempotent
(`readOnlyHint: true`, `openWorldHint: false`).

## Install

This package is a member of the Roamy npm-workspaces monorepo. Install from the
**repo root** (hoists `@roamy/core` and the MCP deps into the shared
`node_modules`):

```bash
npm install
```

## Build & start

```bash
npm run build          # tsc -b across the workspace (builds @roamy/core first)
npm run start          # node dist/index.js   — serves the MCP endpoint
# or, for the dev loop (no build step, via tsx):
npm run dev
```

The Streamable HTTP MCP endpoint is then served at:

```
http://localhost:${PORT}/mcp      # default PORT=3000
```

## Environment

The **only** environment variable is `PORT` (optional, defaults to `3000`).

There are **NO secrets and NO `.env` needed** — this package reads no API keys
and makes no outbound network calls. (Secrets such as `OPENAI_API_KEY` live only
in `@roamy/api`, never here, and never in any MCP `structuredContent` / `_meta`
or in the widget HTML.)

## Test

```bash
npm test               # from the repo root (vitest run)
# or just this package's suites:
npx vitest run apps/mcp-server
```

The e2e suite (`test/tools-e2e.test.ts`) boots `buildServer()` over an in-memory
transport and calls both tools, asserting `structuredContent` matches the core
output schema and the read-only / closed-world annotations are present — the
automated stand-in for the manual MCP Inspector run below.

## Manual verification (MCP Inspector)

Use the [MCP Inspector](https://github.com/modelcontextprotocol/inspector) to
exercise the live server by hand:

1. `npm run build && npm run start` (or `npm run dev`).
2. Point MCP Inspector at `http://localhost:3000/mcp` (transport: **Streamable
   HTTP**).
3. Run **`search_places`** with `{ "query": "Kyoto" }` — confirm
   `structuredContent` is `{ "places": [ … ] }` and a text content block is present.
4. Run **`build_itinerary`** with
   `{ "destination": "Kyoto", "days": 3, "interests": ["food"], "pace": "relaxed" }`
   — confirm a 3-day `Itinerary` in `structuredContent`, a text recap, and that
   the itinerary-card widget renders (or that the resource
   `ui://roamy/itinerary-card.html` is listed).
5. Confirm both tools show `readOnlyHint: true` / `openWorldHint: false`.

Quick transport sanity-check with `curl` (an MCP `initialize` POST) before
involving any host:

```bash
curl -sS -X POST http://localhost:3000/mcp \
  -H 'Content-Type: application/json' \
  -H 'Accept: application/json, text/event-stream' \
  -d '{"jsonrpc":"2.0","id":1,"method":"initialize","params":{"protocolVersion":"2025-06-18","capabilities":{},"clientInfo":{"name":"curl","version":"0"}}}'
```

## Connect to ChatGPT (developer mode)

ChatGPT must reach the server over **HTTPS**, so expose the local `/mcp` endpoint
with a tunnel such as [ngrok](https://ngrok.com/):

1. Start the server: `npm run start` (listening on `PORT`, default `3000`).
2. In another terminal, open an HTTPS tunnel:
   ```bash
   ngrok http 3000
   ```
3. Copy the public URL ngrok prints and append `/mcp`, e.g.
   `https://<id>.ngrok-free.app/mcp`. Sanity-check it with the `curl` initialize
   POST above before involving ChatGPT.
4. In **ChatGPT** go to **Settings → Apps & Connectors → Advanced → Developer mode → Create** and paste the `https://<id>.ngrok-free.app/mcp` URL.

> The ngrok URL **rotates on every restart** — if you restart ngrok, re-paste the
> new URL into the ChatGPT connector (or use a reserved ngrok domain). Pointing
> ChatGPT at `http://localhost` will not work; it must be the HTTPS tunnel URL.
