// tri-host-smoke.test.ts — automated cross-host packaging proof (CORE-01, Phase 1 criterion 5).
//
// Drives the three host-style entrypoints in `smoke/` as the real toolchain
// would, proving `@roamy/core` resolves + runs/typechecks identically across:
//   - Node/api-style runtime import   (smoke/node-host.ts  → NODE_HOST_OK)
//   - MCP-style runtime import        (smoke/mcp-host.ts   → MCP_HOST_OK)
//   - bundler/client-style type-only  (smoke/client-host.ts via tsc --noEmit)
//
// This test file (not core src) is allowed to use `node:child_process`; core
// itself stays pure. It assumes the standard `npm install` → `npm run build`
// → `npm test` sequence has hoisted `node_modules/@roamy/core` and built
// `packages/core/dist` (both true in CI and the documented local flow).
import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { dirname, resolve } from "node:path";
import { existsSync } from "node:fs";
import { describe, it, expect, beforeAll } from "vitest";

// packages/core/test → repo root is three levels up.
const here = dirname(fileURLToPath(import.meta.url));
const repoRoot = resolve(here, "..", "..", "..");
const smokeTsconfig = resolve(repoRoot, "smoke", "tsconfig.json");

// Spawning the TS toolchain (tsx / tsc) is slow; give each step generous room.
const TIMEOUT_MS = 120_000;

function run(cmd: string, args: string[]): string {
  return execFileSync(cmd, args, {
    cwd: repoRoot,
    encoding: "utf8",
    stdio: ["ignore", "pipe", "pipe"],
  });
}

describe("tri-host smoke (cross-host packaging of @roamy/core)", () => {
  beforeAll(() => {
    // Guard the resolution dependency the smoke scripts rely on: the hoisted
    // workspace symlink and the compiled dist must both exist.
    expect(
      existsSync(resolve(repoRoot, "node_modules", "@roamy", "core")),
      "node_modules/@roamy/core (hoisted workspace symlink) must exist — run `npm install`",
    ).toBe(true);
    expect(
      existsSync(resolve(repoRoot, "packages", "core", "dist", "index.js")),
      "packages/core/dist must be built — run `npm run build`",
    ).toBe(true);
  });

  it(
    "Node/api-style host resolves core runtime and builds a valid Itinerary",
    () => {
      const out = run("npx", ["tsx", "smoke/node-host.ts"]);
      expect(out).toContain("NODE_HOST_OK");
    },
    TIMEOUT_MS,
  );

  it(
    "MCP-style host runs buildItinerary deterministically (no LLM/network)",
    () => {
      const out = run("npx", ["tsx", "smoke/mcp-host.ts"]);
      expect(out).toContain("MCP_HOST_OK");
    },
    TIMEOUT_MS,
  );

  it(
    "all three hosts typecheck against core's types-first exports map",
    () => {
      // tsc exits 0 on success; execFileSync throws if it exits non-zero.
      expect(() =>
        run("npx", ["tsc", "-p", smokeTsconfig, "--noEmit"]),
      ).not.toThrow();
    },
    TIMEOUT_MS,
  );
});
