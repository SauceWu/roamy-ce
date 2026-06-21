import { describe, it, expect } from "vitest";
import { AuthError, type SessionClaimsT } from "@roamy/auth";
import { signSession, verifySession } from "./sign.js";

// Fixed fixture secret — sign/verify is deterministic per (token, secret, nowSec).
const SECRET = "test-session-secret-0123456789";
const WRONG_SECRET = "another-secret-9876543210";

function makeClaims(overrides: Partial<SessionClaimsT> = {}): SessionClaimsT {
  const iat = 1_700_000_000;
  return {
    sub: "user-123",
    iss: "roamy-api",
    iat,
    exp: iat + 3600,
    ver: 1,
    ...overrides,
  };
}

// nowSec well inside the token's [iat, exp) window.
const NOW_VALID = 1_700_000_000 + 60;

describe("signSession / verifySession", () => {
  it("round-trips: a freshly signed token verifies back to deeply-equal claims", () => {
    const claims = makeClaims();
    const token = signSession(claims, SECRET);
    expect(token.split(".")).toHaveLength(3); // header.payload.sig (base64url)
    const back = verifySession(token, SECRET, NOW_VALID);
    expect(back).toEqual(claims);
  });

  it("is idempotent: verifying the same (token, secret, nowSec) yields equal results", () => {
    const token = signSession(makeClaims(), SECRET);
    const a = verifySession(token, SECRET, NOW_VALID);
    const b = verifySession(token, SECRET, NOW_VALID);
    expect(a).toEqual(b);
  });

  it("rejects a token verified with the wrong secret -> AuthError('malformed')", () => {
    const token = signSession(makeClaims(), SECRET);
    try {
      verifySession(token, WRONG_SECRET, NOW_VALID);
      throw new Error("expected throw");
    } catch (e) {
      expect(e).toBeInstanceOf(AuthError);
      expect((e as AuthError).kind).toBe("malformed");
    }
  });

  it("rejects a tampered payload segment -> AuthError('malformed')", () => {
    const token = signSession(makeClaims({ sub: "user-123" }), SECRET);
    const parts = token.split(".");
    // Flip the payload to a different valid-claims base64url WITHOUT re-signing.
    const forgedPayload = Buffer.from(
      JSON.stringify(makeClaims({ sub: "attacker" })),
      "utf8",
    ).toString("base64url");
    const tampered = `${parts[0]}.${forgedPayload}.${parts[2]}`;
    try {
      verifySession(tampered, SECRET, NOW_VALID);
      throw new Error("expected throw");
    } catch (e) {
      expect(e).toBeInstanceOf(AuthError);
      expect((e as AuthError).kind).toBe("malformed");
    }
  });

  it("rejects a token whose segment count !== 3 -> AuthError('malformed')", () => {
    for (const bad of ["only.two", "a.b.c.d", "nodots"]) {
      try {
        verifySession(bad, SECRET, NOW_VALID);
        throw new Error("expected throw");
      } catch (e) {
        expect(e).toBeInstanceOf(AuthError);
        expect((e as AuthError).kind).toBe("malformed");
      }
    }
  });

  it("rejects a token whose payload is not valid base64url JSON -> AuthError('malformed')", () => {
    const token = signSession(makeClaims(), SECRET);
    const parts = token.split(".");
    const garbage = Buffer.from("not json at all", "utf8").toString("base64url");
    // Re-sign garbage so the HMAC passes but SessionClaims.parse must fail.
    // (We can't easily re-sign here without the impl; use a clearly-not-base64url
    // payload that also breaks decoding/parse — segment stays length-3.)
    const broken = `${parts[0]}.${garbage}.${parts[2]}`;
    try {
      verifySession(broken, SECRET, NOW_VALID);
      throw new Error("expected throw");
    } catch (e) {
      expect(e).toBeInstanceOf(AuthError);
      expect((e as AuthError).kind).toBe("malformed");
    }
  });

  it("rejects a payload that does not satisfy SessionClaims -> AuthError('malformed')", () => {
    // Sign a structurally-wrong payload so the HMAC is valid but parse fails.
    const badShape = { sub: "x" } as unknown as SessionClaimsT; // missing iss/iat/exp/ver
    const token = signSession(badShape, SECRET);
    try {
      verifySession(token, SECRET, NOW_VALID);
      throw new Error("expected throw");
    } catch (e) {
      expect(e).toBeInstanceOf(AuthError);
      expect((e as AuthError).kind).toBe("malformed");
    }
  });

  it("rejects an expired token (nowSec >= exp) -> AuthError('expired')", () => {
    const claims = makeClaims();
    const token = signSession(claims, SECRET);
    try {
      verifySession(token, SECRET, claims.exp); // exactly at expiry
      throw new Error("expected throw");
    } catch (e) {
      expect(e).toBeInstanceOf(AuthError);
      expect((e as AuthError).kind).toBe("expired");
    }
  });
});
