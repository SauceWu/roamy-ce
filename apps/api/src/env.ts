// Environment custody for @roamy/api (API-05 / API-08).
//
// readEnv() is the ONE place process.env is read for config. It fail-fasts at
// boot when a required secret is missing so a misconfigured server never silently
// starts. The model name is NEVER hardcoded — it lives only in OPENAI_MODEL.
//
// TELEGRAM_BOT_TOKEN is a PURE server-side secret (Phase 5, TG-02): it is read
// here only, never carries an EXPO_PUBLIC_ prefix, never ships in any client
// bundle, and never appears in any HTTP response, log line, or error body.
//
// TELEGRAM_BOT_TOKEN is OPTIONAL (SF-02): it is only needed when Telegram Mini
// App auth is actually exercised, so a web-only / CI / local deploy can start
// with ONLY OPENAI_* set. readEnv() does NOT fail-fast on it. When absent, the
// auth seam rejects any `Authorization: tma <raw>` request with 401 (cannot
// verify) — it does NOT silently pass.
//
// SESSION_SECRET is a PURE server-side secret (Phase 6, AUTH-01): it is the HMAC
// signing key for Roamy's own session tokens. It is read here only, REQUIRED
// (fail-fast), never carries an EXPO_PUBLIC_ prefix, never ships in any client
// bundle (it is in the bundle-purity FORBIDDEN_TOKENS), and never appears in any
// HTTP response, log line, or error body. Leaking it = anyone can forge any
// identity, so it is treated at the same severity as OPENAI_API_KEY.
import "dotenv/config";

// ROAMY_DB_PATH is the sqlite file path for the persistence layer (Phase 8). It
// is NOT a secret (a filesystem path, never a credential), so it does NOT
// fail-fast and is NOT in the bundle-purity FORBIDDEN_TOKENS — it simply defaults
// to "./roamy.db" when unset. ":memory:" is used by tests via direct injection,
// never through this env path.
export interface Env {
  OPENAI_API_KEY: string;
  OPENAI_MODEL: string;
  TELEGRAM_BOT_TOKEN?: string; // optional; absence => authSeam 401s tma requests
  SESSION_SECRET: string; // REQUIRED; HMAC signing key for session tokens
  ROAMY_DB_PATH: string; // non-secret sqlite path; defaults to ./roamy.db
  PORT: number;
}

export function readEnv(): Env {
  const { OPENAI_API_KEY, OPENAI_MODEL, TELEGRAM_BOT_TOKEN, SESSION_SECRET, PORT } =
    process.env;
  if (!OPENAI_API_KEY) throw new Error("Missing OPENAI_API_KEY");
  if (!OPENAI_MODEL) throw new Error("Missing OPENAI_MODEL"); // model NEVER hardcoded
  // fail-fast: SESSION_SECRET is the identity-authority signing key. Booting
  // without it means session tokens could not be signed/verified — never start.
  if (!SESSION_SECRET) throw new Error("Missing SESSION_SECRET");
  // Enforce a 256-bit minimum (NIST SP 800-107 for HMAC-SHA256 keys). A short
  // SESSION_SECRET passes the existence check but has too little entropy to be a
  // safe signing key — fail-fast rather than sign forgeable tokens.
  if (SESSION_SECRET.length < 32)
    throw new Error("SESSION_SECRET too short — must be >= 32 chars (256 bits)");
  // NOT fail-fast: TELEGRAM_BOT_TOKEN is only required to verify Telegram
  // initData. Absence is a valid (non-Telegram) deploy — the seam 401s instead.
  return {
    OPENAI_API_KEY,
    OPENAI_MODEL,
    TELEGRAM_BOT_TOKEN: TELEGRAM_BOT_TOKEN || undefined,
    SESSION_SECRET,
    // Non-secret sqlite path; default keeps a zero-config local deploy working.
    ROAMY_DB_PATH: process.env.ROAMY_DB_PATH ?? "./roamy.db",
    PORT: Number(process.env.PORT ?? 3000),
  };
}
