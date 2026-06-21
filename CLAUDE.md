<!-- GSD:project-start source:PROJECT.md -->
## Project

**Roamy**

Roamy 是一个 AI 旅行行程规划产品，采用「一套核心逻辑 + 多个外壳」架构。用户输入目的地、天数、兴趣和节奏，Roamy 生成结构化的逐日行程。同一套确定性核心逻辑（`@roamy/core`）被三个外壳复用：移动 App 的后端 API、可挂进 ChatGPT 的 MCP server、以及 Expo 移动端 App。面向想要快速拿到可执行旅行计划的普通旅行者。

**Core Value:** 核心逻辑只写一次（在 `@roamy/core`），被 api / mcp-server / mobile 三端真正复用且永不重复实现 —— 这是选 TypeScript 的全部理由，也是必须守住的架构前提。

### Constraints

- **Tech stack**: TypeScript strict 全程；core 不依赖任何 UI / 网络 / 宿主框架 / 大模型 — 保证可被三端纯复用
- **Security**: 任何密钥只在服务端，绝不进客户端或 MCP 的 structuredContent/_meta
- **Idempotency**: 所有工具/接口设计成幂等
- **UI quality**: 移动端页面需精心设计，不能糊弄（用户明确强调）
- **Delivery**: 严格按 core→mcp-server→api→mobile 顺序，每步交付可运行的最小版本，等用户确认再继续
- **Config**: 模型名等用 env 配置，不写死（OPENAI_MODEL / OPENAI_API_KEY / PORT）
<!-- GSD:project-end -->

<!-- GSD:stack-start source:research/STACK.md -->
## Technology Stack

## TL;DR — Verification Verdicts (read this first)
| Spec claim | Verdict | Evidence |
|------------|---------|----------|
| `@modelcontextprotocol/ext-apps` package exists with that exact name | **TRUE** | Published on npm, v1.7.4 (modified 2026-06-05). Official OpenAI Apps SDK docs import from it. |
| `registerAppTool` symbol exists | **TRUE** | Imported from `@modelcontextprotocol/ext-apps/server` in official OpenAI docs. |
| `registerAppResource` symbol exists | **TRUE** | Same import path, official docs. |
| UI resource MIME `text/html;profile=mcp-app` | **TRUE** | Exact string confirmed by OpenAI docs. Prefer the exported `RESOURCE_MIME_TYPE` constant over hardcoding. |
| `@modelcontextprotocol/sdk` server/HTTP API (`McpServer`, `StreamableHTTPServerTransport`, `registerTool`) | **TRUE** | v1.29.0 (modified 2026-06-04). |
| zod → JSON Schema for OpenAI Structured Outputs | **TRUE, but use zod v4 native `z.toJSONSchema()`**, NOT the third-party `zod-to-json-schema` lib | See zod section. |
## Recommended Stack
### Core Technologies
| Technology | Version | Purpose | Why Recommended |
|------------|---------|---------|-----------------|
| Node.js | 22 LTS (>=20.19) | Runtime for api + mcp-server | Current LTS; required floor for several deps. Pin via `.nvmrc` + `engines`. |
| TypeScript | 5.9.x | Strict types across all packages | `strict: true` mandated by spec. Use `moduleResolution: "bundler"` so workspace `exports` maps resolve. |
| npm workspaces | npm 10+ (bundled with Node 22) | Monorepo package manager | **Recommended over pnpm** for this exact setup — see "npm vs pnpm" below. Flat hoisting is what Expo's monorepo docs assume by default; least friction with Metro. |
| zod | 4.4.x | Shared runtime schemas + inferred types in `@roamy/core` | Single source of truth for Place/ItineraryInput/Itinerary. v4 adds native `z.toJSONSchema()` — eliminates a dependency. |
| OpenAI Node SDK (`openai`) | 6.42.x | `response_format: { type: "json_schema" }` Structured Outputs in api | Official SDK; supports strict Structured Outputs and `zodResponseFormat`/`zodTextFormat` helpers. |
| `@modelcontextprotocol/sdk` | 1.29.x | MCP server core: `McpServer`, `StreamableHTTPServerTransport`, `registerTool` | Official MCP TS SDK. `ext-apps` is built on top of it. |
| `@modelcontextprotocol/ext-apps` | 1.7.x | `registerAppTool` / `registerAppResource` / `RESOURCE_MIME_TYPE` for ChatGPT Apps UI | Official MCP Apps extension (standardized Jan 2026, co-developed with OpenAI + MCP-UI). Exactly what the spec calls for. |
| Express | 5.2.x | HTTP shell for `@roamy/api` | Express 5 is the current stable line. Note breaking changes from v4 (async error handling now built in, `req.query` getter, path-to-regexp v8). |
| Expo SDK | SDK 54 (`expo@~54`) | RN app shell for `@roamy/mobile` | Use the SDK 54 line. Enables package `exports` + experimental symlink support in Metro, has first-class monorepo support. (npm `latest` tag may show a higher canary major — pin to the documented stable SDK, do not float.) |
### Supporting Libraries
| Library | Version | Purpose | When to Use |
|---------|---------|---------|-------------|
| `cors` | 2.8.x | CORS middleware for api | Required by spec (`CORS`). |
| `dotenv` | 16.x | Load `.env` (OPENAI_API_KEY/OPENAI_MODEL/PORT) | api + mcp-server. Node 22 also has native `--env-file`; either is fine. |
| `express-async` (or rely on Express 5 native) | — | Async error propagation | Express 5 forwards rejected promise errors to error middleware automatically; no wrapper lib strictly needed. |
| `@expo/metro-config` / `metro` | matches Expo SDK | Metro config for monorepo resolution | Needed only if you must hand-tune `watchFolders`/`nodeModulesPaths` for the workspace. |
| `react-native-safe-area-context`, `react-native-svg`, an icon set | per Expo SDK | Mobile UI polish (timeline rendering) | Spec demands carefully designed UI, not a list dump — these support a proper timeline component. |
### Development Tools
| Tool | Purpose | Notes |
|------|---------|-------|
| `tsx` | Run TS directly for api/mcp-server in dev | Fast, no build step in dev. |
| `tsc -b` (project references) | Build/typecheck `@roamy/core` and shells | Use TS project references so core typechecks once and shells consume it. |
| `eslint` + `@typescript-eslint` | Lint, enforce strict | Flat config (`eslint.config.js`). |
| `ngrok` | Expose local `/mcp` over HTTPS for ChatGPT dev mode | Spec's stated dev flow: ChatGPT → Settings → Apps & Connectors → Advanced → Developer mode → Create. |
## How the high-risk pieces actually fit together
### MCP Apps server (`@roamy/mcp-server`) — VERIFIED API
- `registerAppTool(server, name, { title, inputSchema, outputSchema, _meta: { ui: { resourceUri } }, annotations }, handler)` — handler returns `{ structuredContent, content: [{ type: "text", text }], _meta }`. This matches the spec's "outputSchema + structuredContent + content text + readOnlyHint" requirement exactly.
- `registerAppResource(server, name, "ui://widget/...html", {}, handler)` — handler returns `{ contents: [{ uri, mimeType: RESOURCE_MIME_TYPE, text: "<html>..." }] }`. This is the per-day itinerary card widget.
- Annotations object supports `readOnlyHint`, `openWorldHint`, `destructiveHint`. Both Roamy tools (`search_places`, `build_itinerary`) are read-only → `readOnlyHint: true`, `destructiveHint: false`.
- HTTP: serve `/mcp` via `StreamableHTTPServerTransport` (the current MCP HTTP transport; the old SSE transport is legacy).
- Resource URIs use the `ui://` scheme; widget bundles are registered as resources and rendered in a sandboxed iframe by the host.
### zod → JSON Schema for OpenAI Structured Outputs (api)
- zod v4 ships `z.toJSONSchema(schema)` producing standards-compliant JSON Schema.
- For object schemas it emits `"additionalProperties": false` by default and populates the `required` array — which is exactly what OpenAI strict Structured Outputs demands.
- **Strict-mode gotcha (critical):** OpenAI strict mode requires *every* property to be listed in `required`. zod `.optional()` fields would normally be omitted from `required`. zod v4's JSON Schema export for OpenAI-compatible/strict targets handles this by converting optional → required-but-nullable. Practically: prefer `.nullable()` over `.optional()` in the Itinerary schema, or use the OpenAI SDK helper which enforces this.
- **Simplest path:** use the OpenAI SDK's built-in zod helper (`zodTextFormat` / `zodResponseFormat` from `openai/helpers/zod`) which converts the zod schema, sets `strict: true`, and wires `response_format`/`text.format` for you — fewer hand-rolled JSON Schema bugs.
- Other strict constraints to respect in the schema: no `minLength`/`maxLength`/`format`/`pattern` on some types, root must be an object, limited nesting/property counts. Keep Itinerary flat-ish.
### `@roamy/core` consumed by Expo/React Native — bundling constraint
- **Metro does NOT run `tsc`.** It transpiles via Babel and can consume TS/JSX source directly, so `@roamy/core` *can* be consumed as TS source — BUT only if Metro is told where to look and the package `exports` map points at source.
- **Two viable strategies:**
- **`exports` field hazard (SDK 53+):** Metro now reads the `package.json` `exports` field by default. If core's `exports` map lists the `types` condition after `import`/`require`, TypeScript may fail to resolve types. **Put `types` first** in every conditional exports block.
- **Keep core pure (spec constraint):** core must not import any UI/network/host/LLM code. This is what makes it Metro-safe — no Node built-ins (`fs`, `http`) leaking into the RN bundle. The mock `searchPlaces` must avoid Node-only APIs.
## npm vs pnpm — recommendation: **npm workspaces**
| Factor | npm workspaces | pnpm workspaces |
|--------|---------------|-----------------|
| Expo/Metro compatibility | Flat `node_modules` hoisting is exactly the layout Expo's monorepo docs assume; works out of the box | pnpm's isolated/symlinked layout fights Metro & RN native modules; community fix is `node-linker=hoisted` (i.e. give up pnpm's main benefit) |
| Setup friction for a 3-shell + Expo greenfield | Lowest | Highest (codegen/Kotlin/dependency-resolution gotchas documented) |
| Disk/speed | Worse | Better |
| Strictness (phantom deps) | Looser | Stricter |
## Installation
# In each package as appropriate (workspace root uses npm workspaces)
# @roamy/core
# @roamy/api
# @roamy/mcp-server
# @roamy/mobile (created via Expo)
# then add the shared core (compiled dist consumption)
# Root dev tooling
## Alternatives Considered
| Recommended | Alternative | When to Use Alternative |
|-------------|-------------|-------------------------|
| zod v4 native `z.toJSONSchema()` | `zod-to-json-schema` (3.25.x) or `openai-zod-to-json-schema` | Only if pinned to zod v3. On zod v4, native is better and removes a dep. |
| npm workspaces | pnpm workspaces | Team is pnpm-fluent and accepts `node-linker=hoisted` + Metro symlink config. |
| Compiled `dist` for core | TS-source consumption via Metro `watchFolders` | Want instant core edits in mobile dev loop and accept extra Metro config. |
| `StreamableHTTPServerTransport` | SSE transport | Never for new builds — SSE transport is legacy. |
| OpenAI SDK zod helper (`zodResponseFormat`) | Hand-built JSON Schema string | Need a schema shape the helper can't express; then hand-roll + test strict-mode rules. |
| Express 5 | Express 4, Fastify, Hono | Express 4 only if a dep is incompatible with v5; Hono/Fastify if you want perf/edge — but spec says Express. |
## What NOT to Use
| Avoid | Why | Use Instead |
|-------|-----|-------------|
| `zod-to-json-schema` on a zod v4 project | Redundant dependency; native export is maintained and OpenAI-aware | `z.toJSONSchema()` |
| Hardcoding `"text/html;profile=mcp-app"` | Brittle if the constant changes | `RESOURCE_MIME_TYPE` from `@modelcontextprotocol/ext-apps/server` |
| `.optional()` everywhere in the OpenAI output schema | OpenAI strict mode requires all fields in `required`; optionals break generation | `.nullable()` (required-but-nullable) |
| pnpm isolated linker with Expo | Documented native build / codegen failures | npm workspaces (or pnpm `node-linker=hoisted`) |
| MCP SSE server transport | Legacy | `StreamableHTTPServerTransport` at `/mcp` |
| Putting secrets in MCP `structuredContent`/`_meta` or widget HTML | Host-visible; violates spec security constraint | Keep keys server-side only |
| Node built-ins (`fs`, `http`) inside `@roamy/core` | Breaks Metro/RN bundle; violates "core is pure" | Keep core pure TS + zod only |
## Stack Patterns by Variant
- Ship `@roamy/core` as compiled `dist/` with `exports` (`types` listed first).
- npm workspaces + standard Expo `metro.config.js` monorepo template.
- Because Metro then needs zero special resolution logic.
- Point core `exports` at `./src/index.ts`, add to Metro `watchFolders`, enable `unstable_enablePackageExports`.
- Because Metro can transpile TS source directly, but it costs config + footguns.
- Set `node-linker=hoisted` and add Metro symlink/exports flags.
- Because pnpm's default isolated layout breaks RN native module resolution.
## Version Compatibility
| Package A | Compatible With | Notes |
|-----------|-----------------|-------|
| `@modelcontextprotocol/ext-apps@1.7.x` | `@modelcontextprotocol/sdk@1.29.x` | ext-apps builds on the SDK; keep them in lockstep / matching minor ranges. |
| zod@4.4.x | `openai@6.42.x` zod helpers | OpenAI SDK `openai/helpers/zod` targets zod v4. Confirm helper import path against installed SDK. |
| Expo SDK 54 | Metro w/ `exports` + symlinks | `exports` enabled by default since SDK 53; ensure core's `exports` lists `types` first. |
| Express 5.2.x | Node 22 | Express 5 needs Node >=18; v5 has breaking changes from v4 (async errors, `req.query`, path-to-regexp v8). |
| TypeScript 5.9 | `moduleResolution: "bundler"` | Required for workspace `exports` map resolution across shells. |
## Sources
- OpenAI Apps SDK — "Build your MCP server" (developers.openai.com/apps-sdk/build/mcp-server) — VERIFIED exact imports `registerAppResource`/`registerAppTool`/`RESOURCE_MIME_TYPE` from `@modelcontextprotocol/ext-apps/server`, MIME `text/html;profile=mcp-app`, structuredContent/content/annotations shape. **HIGH**
- npm registry (`npm view`) on 2026-06-14 — `@modelcontextprotocol/ext-apps@1.7.4` (mod 2026-06-05), `@modelcontextprotocol/sdk@1.29.0` (mod 2026-06-04), `openai@6.42.0`, `zod@4.4.3`, `zod-to-json-schema@3.25.2`, `express@5.2.1`. **HIGH**
- MCP blog — "MCP Apps: Bringing UI Capabilities to MCP Clients" (blog.modelcontextprotocol.io/posts/2026-01-26-mcp-apps/) — standardization context, `ui://` scheme, co-developed with OpenAI + MCP-UI. **HIGH**
- modelcontextprotocol/typescript-sdk (GitHub) + ts.sdk.modelcontextprotocol.io — `McpServer`, `StreamableHTTPServerTransport`, `registerTool` API. **HIGH**
- zod v4 docs / OpenAI Structured Outputs guide (developers.openai.com/api/docs/guides/structured-outputs) + community write-ups — native `z.toJSONSchema()`, `additionalProperties:false`, required-array, optional→nullable strict-mode behavior. **HIGH** on native export existence, **MEDIUM** on exact optional-handling edge cases (verify against installed zod version).
- Expo docs — "Work with monorepos" + Metro `exports`/symlink discussions, Callstack RN-pnpm guide — npm-vs-pnpm friction, Metro source-vs-compiled consumption, `exports` `types`-first hazard. **HIGH** on npm recommendation, **MEDIUM** on exact Expo SDK number (pin against docs.expo.dev at init).
<!-- GSD:stack-end -->

<!-- GSD:conventions-start source:CONVENTIONS.md -->
## Conventions

Conventions not yet established. Will populate as patterns emerge during development.
<!-- GSD:conventions-end -->

<!-- GSD:architecture-start source:ARCHITECTURE.md -->
## Architecture

Architecture not yet mapped. Follow existing patterns found in the codebase.
<!-- GSD:architecture-end -->

<!-- GSD:skills-start source:skills/ -->
## Project Skills

No project skills found. Add skills to any of: `.claude/skills/`, `.agents/skills/`, `.cursor/skills/`, `.github/skills/`, or `.codex/skills/` with a `SKILL.md` index file.
<!-- GSD:skills-end -->

<!-- GSD:workflow-start source:GSD defaults -->
## GSD Workflow Enforcement

Before using Edit, Write, or other file-changing tools, start work through a GSD command so planning artifacts and execution context stay in sync.

Use these entry points:
- `/gsd-quick` for small fixes, doc updates, and ad-hoc tasks
- `/gsd-debug` for investigation and bug fixing
- `/gsd-execute-phase` for planned phase work

Do not make direct repo edits outside a GSD workflow unless the user explicitly asks to bypass it.
<!-- GSD:workflow-end -->



<!-- GSD:profile-start -->
## Developer Profile

> Profile not yet configured. Run `/gsd-profile-user` to generate your developer profile.
> This section is managed by `generate-claude-profile` -- do not edit manually.
<!-- GSD:profile-end -->
