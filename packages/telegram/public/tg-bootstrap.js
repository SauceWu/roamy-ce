// Telegram Mini App bootstrap (ES module, browser).
//
// Loaded from the injected <head> AFTER telegram-web-app.js (which populates
// window.Telegram.WebApp) and before the reused app bundle paints. Drives the
// WebApp lifecycle (ready/expand) and reads the theme; outside a Telegram
// webview every call is a safe no-op.
//
// `./tg-adapter.js` is the compiled, dependency-free adapter that scripts/build.mjs
// copies next to this file in the hosted output. Zero secrets — it only ever
// transports the RAW initData via getTelegramAuthHeader() when the app calls it.
import { initWebApp, readTelegramTheme } from "./tg-adapter.js";

initWebApp();

// Theme snapshot is available for the app to map onto its existing UI tokens.
// (Mapping happens in the app layer; we only surface the values here.)
const theme = readTelegramTheme();
if (theme) {
  // Expose for any downstream theme mapping without coupling to it here.
  globalThis.__roamyTelegramTheme = theme;
}
