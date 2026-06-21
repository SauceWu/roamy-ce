// Plan 05-01 — TDD for the initData HMAC verifier + authSeam (TG-02).
//
// authSeam stops being a no-op: it becomes the FIRST real consumer of the
// pluggable auth seam. These tests pin the security contract:
//   - verifyInitData: a KNOWN FIXTURE (fixed botToken, offline-computed hash per
//     the official Telegram algorithm) -> true; tampered -> false; expired ->
//     false; missing hash / missing auth_date -> false.
//   - authSeam (OPTIONAL/deferred-auth): no header / non-tma scheme -> next()
//     (v1 web/mobile pass-through); valid tma + valid initData -> next() (no res
//     write); tma scheme with empty/invalid/expired initData -> 401 invalid_init_data.
//   - bot token NEVER appears in any res body / thrown error.
//
// The fixture is built here with node:crypto so the test itself proves the exact
// algorithm (secret_key = HMAC_SHA256(key="WebAppData", msg=botToken)).
import { describe, it, expect, vi } from "vitest";
import crypto from "node:crypto";
import type { Request, Response } from "express";
import { verifyInitData, makeAuthSeam } from "./auth.js";
import { signSession } from "../auth/sign.js";
import type { SessionClaimsT } from "@roamy/auth";

const BOT_TOKEN = "test-bot-token:AA";
const SESSION_SECRET = "test-session-secret-0123456789";

// The seam now takes deps via DI (SF-01): bot token (optional) + session secret
// (Bearer verification). It never reads process.env.
const authSeam = makeAuthSeam({ botToken: BOT_TOKEN, sessionSecret: SESSION_SECRET });

// Offline-compute a valid initData query string for a given auth_date.
function makeInitData(
  fields: Record<string, string>,
  authDate: number,
  botToken = BOT_TOKEN,
): string {
  const params = new URLSearchParams({
    ...fields,
    auth_date: String(authDate),
  });
  const dataCheckString = [...params.entries()]
    .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))
    .map(([k, v]) => `${k}=${v}`)
    .join("\n");
  const secretKey = crypto
    .createHmac("sha256", "WebAppData")
    .update(botToken)
    .digest();
  const hash = crypto
    .createHmac("sha256", secretKey)
    .update(dataCheckString)
    .digest("hex");
  params.set("hash", hash);
  return params.toString();
}

const NOW = Math.floor(Date.now() / 1000);

describe("verifyInitData (known fixture)", () => {
  it("returns true for a valid, fresh fixture", () => {
    const raw = makeInitData({ user: '{"id":42,"first_name":"Sam"}', query_id: "AAH" }, NOW);
    expect(verifyInitData(raw, BOT_TOKEN, 3600)).toBe(true);
  });

  it("is idempotent: same raw verified twice yields the same result", () => {
    const raw = makeInitData({ user: '{"id":42}' }, NOW);
    expect(verifyInitData(raw, BOT_TOKEN, 3600)).toBe(true);
    expect(verifyInitData(raw, BOT_TOKEN, 3600)).toBe(true);
  });

  it("returns false when a field is tampered after signing (signature mismatch)", () => {
    const raw = makeInitData({ user: '{"id":42}' }, NOW);
    const params = new URLSearchParams(raw);
    params.set("user", '{"id":99}'); // tamper, hash unchanged
    expect(verifyInitData(params.toString(), BOT_TOKEN, 3600)).toBe(false);
  });

  it("returns false when verified with the wrong bot token", () => {
    const raw = makeInitData({ user: '{"id":42}' }, NOW);
    expect(verifyInitData(raw, "other-bot-token:ZZ", 3600)).toBe(false);
  });

  it("returns false when auth_date is older than maxAgeSec (replay/expired)", () => {
    const raw = makeInitData({ user: '{"id":42}' }, NOW - 7200); // 2h old
    expect(verifyInitData(raw, BOT_TOKEN, 3600)).toBe(false);
  });

  it("returns false when hash is missing", () => {
    const params = new URLSearchParams({ user: '{"id":42}', auth_date: String(NOW) });
    expect(verifyInitData(params.toString(), BOT_TOKEN, 3600)).toBe(false);
  });

  it("returns false when auth_date is missing", () => {
    // Sign a payload that has no auth_date at all.
    const params = new URLSearchParams({ user: '{"id":42}' });
    const dataCheckString = [...params.entries()]
      .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))
      .map(([k, v]) => `${k}=${v}`)
      .join("\n");
    const secretKey = crypto.createHmac("sha256", "WebAppData").update(BOT_TOKEN).digest();
    const hash = crypto.createHmac("sha256", secretKey).update(dataCheckString).digest("hex");
    params.set("hash", hash);
    expect(verifyInitData(params.toString(), BOT_TOKEN, 3600)).toBe(false);
  });

  it("returns false for an empty string", () => {
    expect(verifyInitData("", BOT_TOKEN, 3600)).toBe(false);
  });
});

// Minimal Express req/res/next spies for authSeam branch coverage.
function fakeReq(authHeader?: string): Request {
  return {
    header: (name: string) =>
      name.toLowerCase() === "authorization" ? authHeader : undefined,
  } as unknown as Request;
}

// Build a session token for Bearer-branch tests using Plan 02 signSession.
const NOW_SEC = Math.floor(Date.now() / 1000);
function makeSessionToken(
  overrides: Partial<SessionClaimsT> = {},
  secret = SESSION_SECRET,
): string {
  const claims: SessionClaimsT = {
    sub: "user-123",
    iss: "roamy-api",
    iat: NOW_SEC,
    exp: NOW_SEC + 3600,
    ver: 1,
    ...overrides,
  };
  return signSession(claims, secret);
}

function fakeRes(): { res: Response; status: ReturnType<typeof vi.fn>; json: ReturnType<typeof vi.fn> } {
  const json = vi.fn();
  const status = vi.fn().mockReturnValue({ json });
  const res = { status, json } as unknown as Response;
  return { res, status, json };
}

describe("authSeam", () => {
  it("calls next() (deferred-auth pass-through) when Authorization header is absent", () => {
    const { res, status, json } = fakeRes();
    const next = vi.fn();
    authSeam(fakeReq(undefined), res, next);
    expect(next).toHaveBeenCalledTimes(1);
    expect(status).not.toHaveBeenCalled();
    expect(json).not.toHaveBeenCalled();
  });

  it("calls next() (pass-through) for an unknown scheme (e.g. Basic)", () => {
    const { res, status, json } = fakeRes();
    const next = vi.fn();
    authSeam(fakeReq("Basic dXNlcjpwYXNz"), res, next);
    expect(next).toHaveBeenCalledTimes(1);
    expect(status).not.toHaveBeenCalled();
    expect(json).not.toHaveBeenCalled();
  });

  describe("Bearer branch (session identity resolution)", () => {
    it("attaches req.user and calls next() for a valid, unexpired session token", () => {
      const token = makeSessionToken({ sub: "user-abc" });
      const req = fakeReq(`Bearer ${token}`);
      const { res, status, json } = fakeRes();
      const next = vi.fn();
      authSeam(req, res, next);
      expect(next).toHaveBeenCalledTimes(1);
      expect(status).not.toHaveBeenCalled();
      expect(json).not.toHaveBeenCalled();
      expect(req.user).toBeDefined();
      expect(req.user?.sub).toBe("user-abc");
    });

    it("401 { error: 'expired' } for an expired Bearer token (no next)", () => {
      const token = makeSessionToken({ exp: NOW_SEC - 10 });
      const { res, status, json } = fakeRes();
      const next = vi.fn();
      authSeam(fakeReq(`Bearer ${token}`), res, next);
      expect(status).toHaveBeenCalledWith(401);
      expect(json).toHaveBeenCalledWith({ error: "expired" });
      expect(next).not.toHaveBeenCalled();
    });

    it("401 { error: 'malformed' } for a tampered/wrong-signature Bearer token (no next)", () => {
      const token = makeSessionToken({}, "the-wrong-secret"); // signed w/ wrong key
      const { res, status, json } = fakeRes();
      const next = vi.fn();
      authSeam(fakeReq(`Bearer ${token}`), res, next);
      expect(status).toHaveBeenCalledWith(401);
      expect(json).toHaveBeenCalledWith({ error: "malformed" });
      expect(next).not.toHaveBeenCalled();
    });

    it("401 { error: 'malformed' } for garbage in the Bearer slot", () => {
      const { res, status, json } = fakeRes();
      const next = vi.fn();
      authSeam(fakeReq("Bearer not.a.token"), res, next);
      expect(status).toHaveBeenCalledWith(401);
      expect(json).toHaveBeenCalledWith({ error: "malformed" });
      expect(next).not.toHaveBeenCalled();
    });

    it("never leaks the session secret in a 401 body", () => {
      const { res, json } = fakeRes();
      authSeam(fakeReq("Bearer not.a.token"), res, vi.fn());
      const sent = JSON.stringify(json.mock.calls);
      expect(sent).not.toContain(SESSION_SECRET);
    });

    it("leaves req.user undefined for an anonymous request", () => {
      const req = fakeReq(undefined);
      authSeam(req, fakeRes().res, vi.fn());
      expect(req.user).toBeUndefined();
    });
  });

  it("401 invalid_init_data when scheme is 'tma' but raw is empty (forged Telegram claim)", () => {
    const { res, status, json } = fakeRes();
    const next = vi.fn();
    authSeam(fakeReq("tma "), res, next);
    expect(status).toHaveBeenCalledWith(401);
    expect(json).toHaveBeenCalledWith({ error: "invalid_init_data" });
    expect(next).not.toHaveBeenCalled();
  });

  it("calls next() (no res write) for a valid tma initData", () => {
    const raw = makeInitData({ user: '{"id":42}' }, NOW);
    const { res, status, json } = fakeRes();
    const next = vi.fn();
    authSeam(fakeReq(`tma ${raw}`), res, next);
    expect(next).toHaveBeenCalledTimes(1);
    expect(status).not.toHaveBeenCalled();
    expect(json).not.toHaveBeenCalled();
  });

  it("401 invalid_init_data for a tma scheme with an invalid (tampered) initData", () => {
    const raw = makeInitData({ user: '{"id":42}' }, NOW);
    const params = new URLSearchParams(raw);
    params.set("user", '{"id":99}'); // tamper
    const { res, status, json } = fakeRes();
    const next = vi.fn();
    authSeam(fakeReq(`tma ${params.toString()}`), res, next);
    expect(status).toHaveBeenCalledWith(401);
    expect(json).toHaveBeenCalledWith({ error: "invalid_init_data" });
    expect(next).not.toHaveBeenCalled();
  });

  it("never leaks the bot token in the 401 response body", () => {
    const { res, json } = fakeRes();
    authSeam(fakeReq("tma not-a-valid-initdata"), res, vi.fn());
    const sent = JSON.stringify(json.mock.calls);
    expect(sent).not.toContain(BOT_TOKEN);
  });

  // SF-02: a non-Telegram deploy (no botToken configured) must NOT silently
  // pass a tma request — it 401s because it cannot verify.
  describe("with NO botToken configured (non-Telegram deploy)", () => {
    const noTokenSeam = makeAuthSeam({ sessionSecret: SESSION_SECRET });

    it("401 invalid_init_data for a tma request when no token is configured", () => {
      const raw = makeInitData({ user: '{"id":42}' }, NOW); // would be valid WITH a token
      const { res, status, json } = fakeRes();
      const next = vi.fn();
      noTokenSeam(fakeReq(`tma ${raw}`), res, next);
      expect(status).toHaveBeenCalledWith(401);
      expect(json).toHaveBeenCalledWith({ error: "invalid_init_data" });
      expect(next).not.toHaveBeenCalled();
    });

    it("still passes through (next) when no tma header is present", () => {
      const { res, status, json } = fakeRes();
      const next = vi.fn();
      noTokenSeam(fakeReq(undefined), res, next);
      expect(next).toHaveBeenCalledTimes(1);
      expect(status).not.toHaveBeenCalled();
      expect(json).not.toHaveBeenCalled();
    });
  });
});
