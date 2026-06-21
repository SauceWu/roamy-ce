#!/usr/bin/env node
// Bundle-purity gate (MOB-05, WEB-01, threat T-04-12).
//
// The exported web (H5) bundle is world-readable JS. It MUST contain NO secret,
// NO `openai` package, and NO `@roamy/core` zod runtime — the app imports core
// with `import type` ONLY, so zod/core schemas must never get bundled.
//
// This script globs the web export for emitted .js, scans each file, and exits
// NON-zero if any forbidden token appears. It exits 0 on a clean bundle.
//
// Usage:
//   node scripts/check-bundle-purity.mjs [dist-dir]   (default: ./dist)
//
// The optional path arg lets the colocated test point this at a fixture dir,
// so the gate itself is provably non-trivial (see check-bundle-purity.test.mjs).
//
// Phase 9 review conclusion (saved-favorites UI + per-shell auth wiring): NO new
// secret token needed. The auth wiring (Plans 01/02/03) ships only NON-secret
// config (EXPO_PUBLIC_API_URL) and the user's OWN opaque session token — a
// RUNTIME value held in secure-store / localStorage / memory, never a source-
// inlined system secret. Telegram exchanges RAW initData for a Bearer SERVER-
// side (the bot token never reaches the client). All v2 server-only secret env
// names — SESSION_SECRET / TELEGRAM_BOT_TOKEN / DATABASE_URL / OPENAI_* — are
// already in FORBIDDEN_TOKENS below; no EXPO_PUBLIC_*SECRET/KEY env was
// introduced, so nothing was added this phase.

import { readdirSync, readFileSync, statSync } from "node:fs";
import { join, resolve } from "node:path";

// ---------------------------------------------------------------------------
// Forbidden tokens. NON-EMPTY named array — each entry is a token that must NOT
// appear in the shipped web JS. `matchers` carries regex-based patterns (secret
// shapes) so we catch key material that isn't a single literal token.
// ---------------------------------------------------------------------------
export const FORBIDDEN_TOKENS = [
  // The openai package / any direct LLM client must never reach the client.
  "openai",
  // Secret env var name — its presence implies a key was inlined.
  "OPENAI_API_KEY",
  // Generic uppercase secret marker.
  "OPENAI_SECRET",
  // Telegram bot token env var name (Phase 5). The Mini App client only carries
  // the RAW initData; the bot token is a server-only secret and must NEVER be
  // inlined into the shipped Telegram web bundle (threat T-05-07).
  "TELEGRAM_BOT_TOKEN",
  // Session signing secret env var name (Phase 6, threat T-06-05). The HMAC key
  // for Roamy's session tokens is a server-only secret; its presence in any
  // shipped client bundle would let anyone forge any identity.
  "SESSION_SECRET",
  // Postgres connection string env var name (Phase 8, threat T-08-10). NOTE: the
  // DEFAULT sqlite file path (ROAMY_DB_PATH) is NOT a secret — it is a filesystem
  // path, never a credential, so it is deliberately NOT in this gate. But the
  // README-documented production-scale swap to Postgres+Drizzle uses DATABASE_URL,
  // a server-only connection string carrying a password. It is added here AHEAD of
  // that swap so the moment Postgres is adopted the connection string can never be
  // inlined into the shipped client bundle (Phase 8 red line, success criterion 4).
  "DATABASE_URL",
];

export const FORBIDDEN_MATCHERS = [
  // OpenAI secret-key shape: sk-... (project or classic). A real key inlined
  // into the bundle would match this; the placeholder string never ships.
  { name: "openai-key-pattern", re: /sk-[A-Za-z0-9_-]{20,}/ },
  // The `zod` runtime entering the bundle means core was value-imported
  // (MOB-05 violation). We look for zod's package id as a bundled module ref.
  { name: "zod-runtime", re: /["'`/](node_modules\/)?zod(\/|["'`])/ },
];

/** Recursively collect emitted .js files under `dir`. */
function collectJsFiles(dir) {
  const out = [];
  let entries;
  try {
    entries = readdirSync(dir);
  } catch {
    return out;
  }
  for (const entry of entries) {
    const full = join(dir, entry);
    let st;
    try {
      st = statSync(full);
    } catch {
      continue;
    }
    if (st.isDirectory()) {
      out.push(...collectJsFiles(full));
    } else if (entry.endsWith(".js")) {
      out.push(full);
    }
  }
  return out;
}

/**
 * Scan a dist dir. Returns an array of violations: { file, token } | { file, matcher }.
 * Pure (no process.exit) so the test can call it directly AND drive the CLI.
 */
export function scanForViolations(distDir) {
  const violations = [];
  // collectJsFiles only ever yields *.js; this script is *.mjs, so it can never be
  // in the candidate set — no self-exclusion filter is needed (NH-03).
  const files = collectJsFiles(distDir);

  for (const file of files) {
    let content;
    try {
      content = readFileSync(file, "utf8");
    } catch {
      continue;
    }
    for (const token of FORBIDDEN_TOKENS) {
      if (content.includes(token)) violations.push({ file, token });
    }
    for (const { name, re } of FORBIDDEN_MATCHERS) {
      if (re.test(content)) violations.push({ file, matcher: name });
    }
  }
  return violations;
}

/** CLI entry: scan, report, exit 1 on any violation, 0 if clean. */
export function runCli(distArg) {
  const distDir = resolve(distArg ?? "dist");
  const files = collectJsFiles(distDir);
  if (files.length === 0) {
    console.error(
      `check-bundle-purity: no .js files found under ${distDir}. ` +
        `Run \`npm run export:web\` first (or point at a built dir).`,
    );
    return 1;
  }
  const violations = scanForViolations(distDir);
  if (violations.length > 0) {
    console.error(
      `check-bundle-purity: FAILED — forbidden token(s) found in the web bundle (${distDir}):`,
    );
    for (const v of violations) {
      console.error(
        `  ${v.file}: ${v.token ? `literal "${v.token}"` : `pattern <${v.matcher}>`}`,
      );
    }
    console.error(
      "The client must import @roamy/core TYPES only and ship no secret / no openai / no zod runtime.",
    );
    return 1;
  }
  console.log(
    `check-bundle-purity: OK — scanned ${files.length} .js file(s), no forbidden tokens (no secret / openai / zod runtime).`,
  );
  return 0;
}

// Run as CLI only when invoked directly (not when imported by the test).
const invokedDirectly =
  process.argv[1] && resolve(process.argv[1]) === resolve(new URL(import.meta.url).pathname);
if (invokedDirectly) {
  process.exit(runCli(process.argv[2]));
}
