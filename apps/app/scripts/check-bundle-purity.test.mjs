// Proves the bundle-purity gate is NOT a trivially-passing no-op:
//   (a) negative path — a fixture .js containing the literal `openai` makes the
//       script exit NON-zero;
//   (b) positive path — a clean fixture exits zero.
// We spawn the real CLI as a child process so we assert the actual exit code the
// `npm run check:purity` gate would produce.

import { test } from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdtempSync, mkdirSync, writeFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const SCRIPT = join(here, "check-bundle-purity.mjs");

function runAgainst(distDir) {
  return spawnSync(process.execPath, [SCRIPT, distDir], { encoding: "utf8" });
}

function makeFixture(jsContents) {
  const dir = mkdtempSync(join(tmpdir(), "purity-fixture-"));
  const sub = join(dir, "_expo", "static", "js");
  mkdirSync(sub, { recursive: true });
  writeFileSync(join(sub, "bundle.js"), jsContents, "utf8");
  return dir;
}

test("negative path: a bundle containing `openai` exits NON-zero", () => {
  const dir = makeFixture(
    "var x = require('openai'); console.log('this bundle illegally references openai');",
  );
  try {
    const res = runAgainst(dir);
    assert.notEqual(res.status, 0, "expected a NON-zero exit when `openai` is present");
    assert.match(res.stderr, /FAILED/);
    assert.match(res.stderr, /openai/);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test("negative path: an inlined sk- key shape exits NON-zero", () => {
  const dir = makeFixture('const k = "sk-abcdEFGH1234567890ijklmnop";');
  try {
    const res = runAgainst(dir);
    assert.notEqual(res.status, 0, "expected a NON-zero exit when a secret-key shape is present");
    assert.match(res.stderr, /openai-key-pattern|FAILED/);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test("negative path: a bundled zod runtime ref exits NON-zero", () => {
  const dir = makeFixture('var z = __r("node_modules/zod/index.js"); // core was value-imported');
  try {
    const res = runAgainst(dir);
    assert.notEqual(res.status, 0, "expected a NON-zero exit when zod runtime is bundled");
    assert.match(res.stderr, /zod-runtime|FAILED/);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test("negative path: an inlined TELEGRAM_BOT_TOKEN exits NON-zero", () => {
  const dir = makeFixture(
    'const t = process.env.TELEGRAM_BOT_TOKEN; console.log(t);',
  );
  try {
    const res = runAgainst(dir);
    assert.notEqual(
      res.status,
      0,
      "expected a NON-zero exit when TELEGRAM_BOT_TOKEN is present",
    );
    assert.match(res.stderr, /TELEGRAM_BOT_TOKEN|FAILED/);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test("negative path: an inlined SESSION_SECRET exits NON-zero", () => {
  const dir = makeFixture(
    "const s = process.env.SESSION_SECRET; console.log(s);",
  );
  try {
    const res = runAgainst(dir);
    assert.notEqual(
      res.status,
      0,
      "expected a NON-zero exit when SESSION_SECRET is present",
    );
    assert.match(res.stderr, /SESSION_SECRET|FAILED/);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test("negative path: an inlined DATABASE_URL exits NON-zero", () => {
  // Postgres+Drizzle is the documented future swap (Phase 8); DATABASE_URL is a
  // server-only connection string. The gate must fire on it AHEAD of that swap.
  const dir = makeFixture(
    "const u = process.env.DATABASE_URL; // would carry a postgres password\nconsole.log(u);",
  );
  try {
    const res = runAgainst(dir);
    assert.notEqual(
      res.status,
      0,
      "expected a NON-zero exit when DATABASE_URL is present",
    );
    assert.match(res.stderr, /DATABASE_URL|FAILED/);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test("positive path: a clean bundle exits zero", () => {
  const dir = makeFixture(
    "var view = { destination: 'Kyoto', days: 3 }; function render(){ return view; } render();",
  );
  try {
    const res = runAgainst(dir);
    assert.equal(res.status, 0, `expected exit 0 on a clean bundle, got ${res.status}: ${res.stderr}`);
    assert.match(res.stdout, /OK/);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
