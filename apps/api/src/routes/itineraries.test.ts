// Plan 08-02 Task 1 — saved-itinerary routes (POST/GET/GET:id/DELETE).
//
// The product behaviour convergence point for Phase 8. Two red lines proved here:
//   (1) IDOR (success-criteria 3): GET/:id & DELETE/:id on another user's (or a
//       non-existent) record return 404 — NEVER 403, no existence leak (T-08-06/07).
//   (2) Every record is keyed by req.user.sub; cross-user access is impossible and
//       the owner still sees their record after another user's delete attempt.
//
// These tests run the FULL app (buildApp) so requireUser is exercised end-to-end:
// the routes assume an upstream forced-auth guard, and the only way `req.user` is
// populated is a valid Bearer issued by signSession. Two distinct subs (userA /
// userB) prove per-user isolation. The repo is the real node:sqlite impl over an
// in-memory db, so persistence + the (id AND user_id) predicate are genuinely hit.
import { describe, it, expect, vi } from "vitest";
import crypto from "node:crypto";
import request from "supertest";
import { buildApp } from "../app.js";
import { signSession } from "../auth/sign.js";
import { openDb } from "../db/client.js";
import { createItineraryRepo } from "../db/itineraries.js";
import { formatBearer, type SessionClaimsT } from "@roamy/auth";

const SESSION_SECRET = "test-session-secret-0123456789";
const BOT_TOKEN = "test-bot-token:AA";
const NOW_SEC = Math.floor(Date.now() / 1000);

// Offline-compute a valid Telegram initData query string (mirrors the verifier
// algorithm in middleware/auth.ts). Used to prove that even a genuine, fresh
// `tma <initData>` is 401'd at /api/itineraries (SF-01) — only Bearer works.
function makeInitData(authDate = NOW_SEC, botToken = BOT_TOKEN): string {
  const params = new URLSearchParams({ user: "tg-user", auth_date: String(authDate) });
  const dataCheckString = [...params.entries()]
    .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))
    .map(([k, v]) => `${k}=${v}`)
    .join("\n");
  const secretKey = crypto.createHmac("sha256", "WebAppData").update(botToken).digest();
  const hash = crypto.createHmac("sha256", secretKey).update(dataCheckString).digest("hex");
  params.set("hash", hash);
  return params.toString();
}

const goodItinerary = {
  destination: "Kyoto",
  title: null,
  summary: null,
  days: [{ day: 1, area: null, summary: null, items: [] }],
};
const otherItinerary = {
  destination: "Osaka",
  title: null,
  summary: null,
  days: [{ day: 1, area: null, summary: null, items: [] }],
};

function fakeOpenAI() {
  return { chat: { completions: { parse: vi.fn() } } } as never;
}

function makeApp() {
  // Real repo over a fresh in-memory sqlite db per app instance.
  const itineraryRepo = createItineraryRepo(openDb(":memory:"));
  return buildApp({
    openai: fakeOpenAI(),
    model: "test-model",
    sessionSecret: SESSION_SECRET,
    botToken: BOT_TOKEN, // so the auth seam can HMAC-verify tma initData (SF-01)
    itineraryRepo,
  });
}

function bearerFor(sub: string): string {
  const claims: SessionClaimsT = {
    sub,
    iss: "roamy-api",
    iat: NOW_SEC,
    exp: NOW_SEC + 3600,
    ver: 1,
  };
  return formatBearer(signSession(claims, SESSION_SECRET));
}

const userA = bearerFor("user-A");
const userB = bearerFor("user-B");

describe("itineraries routes: CRUD + per-user isolation", () => {
  it("POST / with a valid Itinerary -> 201 {id, createdAt, itinerary}", async () => {
    const res = await request(makeApp())
      .post("/api/itineraries")
      .set("Authorization", userA)
      .send(goodItinerary);
    expect(res.status).toBe(201);
    expect(typeof res.body.id).toBe("string");
    expect(typeof res.body.createdAt).toBe("number");
    expect(res.body.itinerary.destination).toBe("Kyoto");
  });

  it("POST / with an illegal body -> 400 invalid_itinerary (NOT 500)", async () => {
    const res = await request(makeApp())
      .post("/api/itineraries")
      .set("Authorization", userA)
      .send({ not: "an itinerary" });
    expect(res.status).toBe(400);
    expect(res.body).toEqual({ error: "invalid_itinerary" });
  });

  it("GET / -> 200 {itineraries:[...]} newest-first (B before A)", async () => {
    const app = makeApp();
    await request(app).post("/api/itineraries").set("Authorization", userA).send(goodItinerary);
    await request(app).post("/api/itineraries").set("Authorization", userA).send(otherItinerary);
    const res = await request(app).get("/api/itineraries").set("Authorization", userA);
    expect(res.status).toBe(200);
    expect(res.body.itineraries).toHaveLength(2);
    // newest-first: the second save (Osaka) comes first.
    expect(res.body.itineraries[0].itinerary.destination).toBe("Osaka");
    expect(res.body.itineraries[1].itinerary.destination).toBe("Kyoto");
  });

  it("GET /:id own record -> 200 {id, createdAt, itinerary}", async () => {
    const app = makeApp();
    const created = await request(app)
      .post("/api/itineraries")
      .set("Authorization", userA)
      .send(goodItinerary);
    const res = await request(app)
      .get(`/api/itineraries/${created.body.id}`)
      .set("Authorization", userA);
    expect(res.status).toBe(200);
    expect(res.body.id).toBe(created.body.id);
    expect(res.body.itinerary.destination).toBe("Kyoto");
  });

  it("GET /:id that does not exist -> 404 not_found", async () => {
    const res = await request(makeApp())
      .get("/api/itineraries/nope-does-not-exist")
      .set("Authorization", userA);
    expect(res.status).toBe(404);
    expect(res.body).toEqual({ error: "not_found" });
  });

  it("IDOR: userB GET userA's record -> 404 (NOT 403, no existence leak)", async () => {
    const app = makeApp();
    const created = await request(app)
      .post("/api/itineraries")
      .set("Authorization", userA)
      .send(goodItinerary);
    const res = await request(app)
      .get(`/api/itineraries/${created.body.id}`)
      .set("Authorization", userB);
    expect(res.status).toBe(404);
    expect(res.body).toEqual({ error: "not_found" });
  });

  it("IDOR: userB DELETE userA's record -> 404 AND userA still sees it", async () => {
    const app = makeApp();
    const created = await request(app)
      .post("/api/itineraries")
      .set("Authorization", userA)
      .send(goodItinerary);
    const del = await request(app)
      .delete(`/api/itineraries/${created.body.id}`)
      .set("Authorization", userB);
    expect(del.status).toBe(404);
    // The record survives for its owner — isolation, not deletion.
    const owner = await request(app)
      .get(`/api/itineraries/${created.body.id}`)
      .set("Authorization", userA);
    expect(owner.status).toBe(200);
  });

  it("DELETE /:id own record -> 204 then subsequent GET -> 404", async () => {
    const app = makeApp();
    const created = await request(app)
      .post("/api/itineraries")
      .set("Authorization", userA)
      .send(goodItinerary);
    const del = await request(app)
      .delete(`/api/itineraries/${created.body.id}`)
      .set("Authorization", userA);
    expect(del.status).toBe(204);
    const after = await request(app)
      .get(`/api/itineraries/${created.body.id}`)
      .set("Authorization", userA);
    expect(after.status).toBe(404);
  });

  it("DELETE /:id repeated -> 404 (idempotent, same code as not-found)", async () => {
    const app = makeApp();
    const created = await request(app)
      .post("/api/itineraries")
      .set("Authorization", userA)
      .send(goodItinerary);
    await request(app)
      .delete(`/api/itineraries/${created.body.id}`)
      .set("Authorization", userA);
    const again = await request(app)
      .delete(`/api/itineraries/${created.body.id}`)
      .set("Authorization", userA);
    expect(again.status).toBe(404);
    expect(again.body).toEqual({ error: "not_found" });
  });

  // --- tma flow boundary (SF-01) -------------------------------------------
  // A genuine, fresh `tma <initData>` passes the auth seam's HMAC verify but does
  // NOT populate req.user, so requireUser 401s it. Telegram Mini App clients must
  // first exchange initData for a Bearer at POST /api/auth/telegram.
  it("GET / with a VALID tma initData -> 401 (must exchange for Bearer first)", async () => {
    const res = await request(makeApp())
      .get("/api/itineraries")
      .set("Authorization", `tma ${makeInitData()}`);
    expect(res.status).toBe(401);
  });
});
