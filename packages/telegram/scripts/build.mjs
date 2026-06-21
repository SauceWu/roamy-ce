#!/usr/bin/env node
// Build the hosted Telegram Mini App by REUSING the Phase-4 web export
// (apps/app/dist) verbatim and injecting a thin Telegram WebApp layer.
//
// What it does (zero new UI, no copy of UI source, no change to apps/app):
//   1. Verify apps/app/dist exists (the reused web build). If missing, print a
//      clear instruction to run `npm run export:web -w @roamy/app` and exit 1.
//   2. Ensure the adapter is compiled (dist/tg-adapter.js). If missing, print a
//      clear instruction to run `tsc -b` and exit 1.
//   3. Copy apps/app/dist -> packages/telegram/dist-web (the hosted output).
//   4. Copy the compiled adapter + the bootstrap module into dist-web.
//   5. Overwrite dist-web/index.html: inject, into <head> BEFORE any app JS,
//      the official telegram-web-app.js runtime and the adapter bootstrap
//      (RESEARCH Pitfall 2 — runtime must load before app JS).
//
// Asset paths in the reused index.html are absolute (/_expo/...): host dist-web
// at the HTTPS origin root so they resolve same-origin (Pitfall 3).
//
// Zero secrets: nothing here references TELEGRAM_BOT_TOKEN or any key.

import { cpSync, existsSync, readFileSync, writeFileSync, rmSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const pkgRoot = resolve(here, "..");
const repoRoot = resolve(pkgRoot, "..", "..");

const appDist = join(repoRoot, "apps", "app", "dist");
const adapterJs = join(pkgRoot, "dist", "tg-adapter.js");
const bootstrapJs = join(pkgRoot, "public", "tg-bootstrap.js");
const outDir = join(pkgRoot, "dist-web");

const TG_RUNTIME =
  '<script src="https://telegram.org/js/telegram-web-app.js"></script>';
const TG_BOOTSTRAP = '<script type="module" src="./tg-bootstrap.js"></script>';

function fail(msg) {
  console.error(`@roamy/telegram build: ${msg}`);
  process.exit(1);
}

// 1. Reused web export must exist.
if (!existsSync(join(appDist, "index.html"))) {
  fail(
    `apps/app/dist not found. Build the reused web UI first:\n` +
      `  npm run export:web -w @roamy/app`,
  );
}

// 2. Adapter must be compiled.
if (!existsSync(adapterJs)) {
  fail(
    `dist/tg-adapter.js not found. Compile the adapter first:\n` +
      `  npm run typecheck -w @roamy/telegram   (or: npx tsc -b packages/telegram)`,
  );
}

// 3. Fresh hosted output = a verbatim copy of the reused web export.
rmSync(outDir, { recursive: true, force: true });
cpSync(appDist, outDir, { recursive: true });

// 4. Drop the thin Telegram layer alongside it.
cpSync(adapterJs, join(outDir, "tg-adapter.js"));
cpSync(bootstrapJs, join(outDir, "tg-bootstrap.js"));

// 5. Inject the runtime + bootstrap into <head> BEFORE any app JS.
const indexPath = join(outDir, "index.html");
let html = readFileSync(indexPath, "utf8");

if (!html.includes("telegram-web-app.js")) {
  const injection = `${TG_RUNTIME}${TG_BOOTSTRAP}`;
  // Guard must assert the OPENING <head ...> tag exists — that is the actual
  // injection target (SF-03). Checking `</head>` was wrong: an HTML with a
  // closing-but-no-opening tag would make html.replace() a silent no-op and
  // we would write an un-injected page (no telegram-web-app.js) to dist-web.
  if (!/<head[^>]*>/i.test(html)) {
    fail(
      "reused index.html has no <head> opening tag to inject into — unexpected export shape.",
    );
  }
  // Insert at the very start of <head> so it precedes every app <script>.
  html = html.replace(/<head([^>]*)>/i, `<head$1>${injection}`);
  writeFileSync(indexPath, html, "utf8");
}

console.log(
  `@roamy/telegram build: OK — hosted Mini App at ${outDir} ` +
    `(reused apps/app/dist + injected telegram-web-app.js & tg-bootstrap).`,
);
