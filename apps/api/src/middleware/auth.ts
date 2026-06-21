// Pluggable auth seam — NOW the first REAL consumer (TG-02).
//
// v1 was an INTENTIONAL no-op pass-through (deferred-auth, threat T-03-08). With
// the Telegram Mini App (Phase 5) this seam gets its first real job: verify the
// raw Telegram `initData` carried as `Authorization: tma <initDataRaw>` with a
// server-side HMAC-SHA256 check. Only a genuine, unexpired initData reaches
// /api/plan; everything else is 401. The seam is still mounted in front of
// /api/plan by buildApp — the route layer is untouched.
//
// Zero new dependencies: the verification is hand-rolled on node:crypto exactly
// per core.telegram.org/bots/webapps. The bot token is a PURE server-side secret
// (never an EXPO_PUBLIC_ var) and NEVER appears in any response body, log line,
// or thrown error.
//
// DI (SF-01): the bot token is INJECTED via makeAuthSeam(botToken) — wired in
// app.ts/index.ts from the single env reader (env.ts). The seam NEVER reads
// process.env itself, so env.ts stays the one place config is read.
import type { RequestHandler } from "express";
import crypto from "node:crypto";
import { AuthError, parseBearer } from "@roamy/auth";
import { verifySession } from "../auth/sign.js";

/**
 * Verify a raw Telegram WebApp `initData` query string against the bot token.
 *
 * Algorithm (verbatim from core.telegram.org/bots/webapps):
 *  1. Parse params, pull out `hash`, remove it from the set.
 *  2. data-check-string = remaining `key=value` pairs sorted by key (lexicographic),
 *     joined by '\n'.
 *  3. secret_key = HMAC_SHA256(key="WebAppData", message=botToken)  — KEY is the
 *     literal "WebAppData", MESSAGE is the bot token (order is NOT reversible).
 *  4. computed = hex(HMAC_SHA256(key=secret_key, message=data-check-string));
 *     compare to `hash` with crypto.timingSafeEqual (NEVER == / ===).
 *  5. auth_date freshness: reject if missing, in the future, or older than maxAgeSec
 *     (replay window; expiresIn=3600 by decision — never 0).
 *
 * Pure & read-only: same initData -> same result, no state mutation (idempotent).
 */
export function verifyInitData(
  initDataRaw: string,
  botToken: string,
  maxAgeSec = 3600,
): boolean {
  if (!initDataRaw) return false;

  const params = new URLSearchParams(initDataRaw);
  const hash = params.get("hash");
  if (!hash) return false;
  params.delete("hash");

  // 1) data-check-string: all fields sorted by key, `key=value`, joined by '\n'.
  const dataCheckString = [...params.entries()]
    .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))
    .map(([k, v]) => `${k}=${v}`)
    .join("\n");

  // 2) secret_key = HMAC_SHA256(key="WebAppData", message=botToken).
  const secretKey = crypto
    .createHmac("sha256", "WebAppData")
    .update(botToken)
    .digest();

  // 3) computed hash, compared timing-safely against the provided hash.
  const computed = crypto
    .createHmac("sha256", secretKey)
    .update(dataCheckString)
    .digest("hex");
  const computedBuf = Buffer.from(computed, "utf8");
  const hashBuf = Buffer.from(hash, "utf8");
  if (computedBuf.length !== hashBuf.length) return false;
  if (!crypto.timingSafeEqual(computedBuf, hashBuf)) return false;

  // 4) auth_date freshness (anti-replay). Missing/future/too-old -> reject.
  const authDate = Number(params.get("auth_date") ?? 0);
  if (!authDate || !Number.isFinite(authDate)) return false;
  const ageSec = Math.floor(Date.now() / 1000) - authDate;
  return ageSec >= 0 && ageSec <= maxAgeSec;
}

// expiresIn window in seconds (decision #1): 1 hour balances usability vs replay.
const MAX_AGE_SEC = 3600;

/** DI for the auth seam (SF-01): secrets injected from env.ts via buildApp. */
export interface AuthSeamDeps {
  // Telegram bot token. Optional (SF-02): absent => tma requests 401 (cannot verify).
  botToken?: string;
  // HMAC signing key for Roamy's own session tokens. Required for Bearer verify.
  sessionSecret: string;
}

/**
 * Build the IDENTITY-RESOLUTION seam (Plan 06-03 upgrade). Secrets are INJECTED
 * via makeAuthSeam(deps) from env.ts (buildApp) — the seam never reads the runtime
 * environment itself.
 *
 * This seam RESOLVES identity; it NEVER forces login (deferred-auth, T-03-08).
 * Forcing login is requireUser's job and is mounted only on save-style routes —
 * NEVER on /api/plan, where anonymous single-shot generation is a v1 invariant.
 *
 * Three branches:
 *  - `Bearer <session>` -> verifySession(sessionSecret). Valid+unexpired ->
 *    attach req.user = claims, next(). A CLAIMED-but-unverifiable token
 *    (expired/malformed/tampered) -> 401 { error: kind } — never silently pass a
 *    forged credential.
 *  - `tma <raw>` -> server-side HMAC verifyInitData (v1/Phase 5 semantics). Valid
 *    & fresh -> next() (no req.user; token exchange happens at /api/auth/telegram).
 *    Missing raw / no botToken / failed-or-expired -> 401 invalid_init_data.
 *  - anything else (no header / unknown scheme) -> next() (anonymous pass-through).
 *
 * Neither the bot token nor the session secret is ever returned, logged, or thrown.
 */
export function makeAuthSeam(deps: AuthSeamDeps): RequestHandler {
  const { botToken, sessionSecret } = deps;
  return (req, res, next) => {
    const header = req.header("authorization") ?? "";
    const [scheme, raw] = header.split(" ");

    // Bearer: a CLAIMED session identity -> must verify. Attach req.user on success.
    if (scheme === "Bearer") {
      const token = parseBearer(header);
      if (!token) {
        res.status(401).json({ error: "malformed" });
        return;
      }
      try {
        const claims = verifySession(token, sessionSecret, nowSec());
        req.user = claims;
        next();
      } catch (e) {
        // AuthError.kind is a safe enum string ("expired" | "malformed"); it never
        // carries the secret or token. Anything unexpected is treated as malformed.
        const kind = e instanceof AuthError ? e.kind : "malformed";
        res.status(401).json({ error: kind });
      }
      return;
    }

    // Telegram: claimed Telegram identity -> server-side initData HMAC (Phase 5).
    if (scheme === "tma") {
      if (!raw || !botToken || !verifyInitData(raw, botToken, MAX_AGE_SEC)) {
        res.status(401).json({ error: "invalid_init_data" });
        return;
      }
      next(); // genuine, unexpired Telegram initData -> proceed
      return;
    }

    // No credential / unknown scheme -> deferred-auth pass-through (T-03-08).
    next();
  };
}

/** Current Unix seconds — isolated so callers/tests reason about one clock. */
function nowSec(): number {
  return Math.floor(Date.now() / 1000);
}
