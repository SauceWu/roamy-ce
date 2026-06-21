// Session token signing/verification — server-only HMAC (AUTH-01, T-06-04/06).
//
// Roamy issues its OWN compact session token, NOT a JWT-library token. The format
// mirrors a JWS compact string (base64url(header).base64url(payload).base64url(sig))
// but is hand-rolled on node:crypto exactly like the v1 Telegram initData path
// (middleware/auth.ts) — no token library, no third-party signing dependency.
//
// The payload IS the @roamy/auth SessionClaims shape; this module reuses the pure
// package for structural validation (SessionClaims.parse) and expiry (isExpired)
// so the token contract is defined exactly once and shared across all shells.
//
// The signing secret (SESSION_SECRET) is INJECTED as a parameter — this module
// NEVER reads the runtime environment directly. buildApp wires it in from the
// single env reader (env.ts), keeping env custody in one place and this module
// pure/testable.
import crypto from "node:crypto";
import {
  AuthError,
  SessionClaims,
  isExpired,
  type SessionClaimsT,
} from "@roamy/auth";

const HEADER = { alg: "HS256", typ: "roamy-session" } as const;

function b64url(input: string | Buffer): string {
  return Buffer.from(input).toString("base64url");
}

function hmac(secret: string, signingInput: string): Buffer {
  return crypto.createHmac("sha256", secret).update(signingInput).digest();
}

/**
 * Sign a SessionClaims payload into a compact token.
 *
 * The caller constructs `claims` (iss="roamy-api", iat=now, exp=now+TTL, ver=1).
 * Returns `base64url(header).base64url(payload).base64url(hmac)`.
 */
export function signSession(claims: SessionClaimsT, secret: string): string {
  const signingInput = `${b64url(JSON.stringify(HEADER))}.${b64url(
    JSON.stringify(claims),
  )}`;
  const sig = b64url(hmac(secret, signingInput));
  return `${signingInput}.${sig}`;
}

/**
 * Verify a compact session token and return its claims.
 *
 * - segment count !== 3 -> AuthError("malformed")
 * - signature mismatch (timing-safe compare, NEVER == / ===) -> AuthError("malformed")
 * - payload not valid base64url JSON / not SessionClaims -> AuthError("malformed")
 * - claims expired (nowSec >= exp) -> AuthError("expired")
 *
 * `secret` is injected; this function never reads the runtime environment. Pure
 * & idempotent for the same (token, secret, nowSec).
 */
export function verifySession(
  token: string,
  secret: string,
  nowSec: number,
): SessionClaimsT {
  const parts = token.split(".");
  if (parts.length !== 3) throw new AuthError("malformed");
  const headerSeg: string = parts[0]!;
  const payloadSeg: string = parts[1]!;
  const sigSeg: string = parts[2]!;

  const signingInput = `${headerSeg}.${payloadSeg}`;
  const expected = b64url(hmac(secret, signingInput));

  // Timing-safe signature comparison. Length-guard first (timingSafeEqual throws
  // on unequal lengths), then constant-time compare. NEVER == / ===.
  const expectedBuf = Buffer.from(expected, "utf8");
  const sigBuf = Buffer.from(sigSeg, "utf8");
  if (expectedBuf.length !== sigBuf.length) throw new AuthError("malformed");
  if (!crypto.timingSafeEqual(expectedBuf, sigBuf)) {
    throw new AuthError("malformed");
  }

  // Signature is authentic. Decode + structurally validate via the pure package.
  let claims: SessionClaimsT;
  try {
    const json = Buffer.from(payloadSeg, "base64url").toString("utf8");
    claims = SessionClaims.parse(JSON.parse(json));
  } catch {
    throw new AuthError("malformed");
  }

  if (isExpired(claims, nowSec)) throw new AuthError("expired");
  return claims;
}
