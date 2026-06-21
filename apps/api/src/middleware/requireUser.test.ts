// Plan 06-03 — requireUser guard (forced-auth ONLY where mounted; NEVER /api/plan).
//
// requireUser is the explicit "must be logged in" gate. It is the inverse of the
// auth seam (which only RESOLVES identity, never forces it). It is mounted only on
// save-style routes (Phase 8); this phase verifies it in isolation. T-03-08: this
// guard MUST NOT be mounted on /api/plan — that is asserted at the app level.
import { describe, it, expect, vi } from "vitest";
import type { Request, Response } from "express";
import type { SessionClaimsT } from "@roamy/auth";
import { requireUser } from "./requireUser.js";

function fakeRes(): {
  res: Response;
  status: ReturnType<typeof vi.fn>;
  json: ReturnType<typeof vi.fn>;
} {
  const json = vi.fn();
  const status = vi.fn().mockReturnValue({ json });
  const res = { status, json } as unknown as Response;
  return { res, status, json };
}

const CLAIMS: SessionClaimsT = {
  sub: "user-123",
  iss: "roamy-api",
  iat: 1000,
  exp: 9_999_999_999,
  ver: 1,
};

describe("requireUser", () => {
  it("calls next() when req.user is present", () => {
    const req = { user: CLAIMS } as unknown as Request;
    const { res, status, json } = fakeRes();
    const next = vi.fn();
    requireUser(req, res, next);
    expect(next).toHaveBeenCalledTimes(1);
    expect(status).not.toHaveBeenCalled();
    expect(json).not.toHaveBeenCalled();
  });

  it("401 { error: 'unauthenticated' } when req.user is absent (no next)", () => {
    const req = {} as unknown as Request;
    const { res, status, json } = fakeRes();
    const next = vi.fn();
    requireUser(req, res, next);
    expect(status).toHaveBeenCalledWith(401);
    expect(json).toHaveBeenCalledWith({ error: "unauthenticated" });
    expect(next).not.toHaveBeenCalled();
  });
});
