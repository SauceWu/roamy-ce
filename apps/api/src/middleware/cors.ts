// CORS allowlist (API-07, threat T-03-05).
//
// Bounded, env-driven origin allowlist. Native RN (Phase 4) sends no Origin so
// CORS only matters for the web (RNW Expo web) and telegram (webview) shells.
// `CORS_ORIGINS` is a comma-separated list so Phase 5 can add real origins
// without a code change. When unset we fall back to BOUNDED dev defaults —
// never a wildcard origin, and the app always mounts cors with credentials off.
//
// CORS correction (Telegram Mini App, BL-01): a Mini App's request Origin is
// YOUR hosting domain (where this web build is served — e.g. an ngrok tunnel or
// your deployment domain), NOT telegram.org. There is therefore NO useful
// telegram.org default: a `*.telegram.org` rule would never match a real Mini
// App request and only gives a false sense of "Telegram is covered". Telegram
// Mini App hosting origins MUST be provided explicitly via CORS_ORIGINS
// (bounded, no wildcard). See apps/api/.env.example.
export function allowedOrigins(): (string | RegExp)[] {
  const fromEnv = (process.env.CORS_ORIGINS ?? "")
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);
  if (fromEnv.length) return fromEnv;
  // Bounded dev default (NOT a wildcard): localhost only. Any real web /
  // Telegram Mini App hosting origin must be added via CORS_ORIGINS.
  return [
    /^http:\/\/localhost:\d+$/, // Expo web / Vite dev
  ];
}
