// Plan 06-03 Task 3 — app-level auth composition + T-03-08 RED-LINE regression.
//
// The single most important assertion in Phase 6 lives here: an ANONYMOUS
// POST /api/plan (no Authorization header) must STILL return 200. Adding login
// (v2) must never force auth onto the v1 anonymous generation path (T-03-08).
// The auth seam only RESOLVES identity; forcing is requireUser's job and is NEVER
// mounted on /api/plan.
//
// Also pins: a valid Bearer still 200 (resolved but not required); an
// expired/tampered Bearer 401 at the seam ("carry a credential -> it must be
// valid", NOT "you must log in"); and /api/auth/register is reachable.
import { describe, it, expect, vi } from "vitest";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import request from "supertest";
import { buildApp } from "./app.js";
import { signSession } from "./auth/sign.js";
import { openDb } from "./db/client.js";
import { createItineraryRepo } from "./db/itineraries.js";
import { formatBearer, type SessionClaimsT } from "@roamy/auth";

const SESSION_SECRET = "test-session-secret-0123456789";

const goodItinerary = {
  destination: "Kyoto",
  title: null,
  summary: null,
  days: [{ day: 1, area: null, summary: null, items: [] }],
};

function fakeOpenAI() {
  return {
    chat: {
      completions: {
        parse: vi.fn().mockResolvedValue({
          choices: [{ message: { refusal: null, parsed: goodItinerary } }],
        }),
      },
    },
  } as never;
}

function makeApp() {
  return buildApp({
    openai: fakeOpenAI(),
    model: "test-model",
    sessionSecret: SESSION_SECRET,
    // Real repo over an in-memory db — the injection link must be wired for the
    // /api/itineraries mount to function.
    itineraryRepo: createItineraryRepo(openDb(":memory:")),
  });
}

const validBody = {
  destination: "Kyoto",
  days: 1,
  interests: ["food"],
  pace: "relaxed" as const,
};

const NOW_SEC = Math.floor(Date.now() / 1000);
function bearerHeader(overrides: Partial<SessionClaimsT> = {}): string {
  const claims: SessionClaimsT = {
    sub: "user-1",
    iss: "roamy-api",
    iat: NOW_SEC,
    exp: NOW_SEC + 3600,
    ver: 1,
    ...overrides,
  };
  return formatBearer(signSession(claims, SESSION_SECRET));
}

describe("app composition: anonymous /api/plan red-line (T-03-08)", () => {
  it("ANONYMOUS POST /api/plan -> 200 (no Authorization header, NEVER 401)", async () => {
    const res = await request(makeApp()).post("/api/plan").send(validBody);
    expect(res.status).toBe(200);
    expect(res.body.destination).toBe("Kyoto");
  });

  it("POST /api/plan with a VALID Bearer -> still 200 (resolved, not required)", async () => {
    const res = await request(makeApp())
      .post("/api/plan")
      .set("Authorization", bearerHeader())
      .send(validBody);
    expect(res.status).toBe(200);
  });

  it("POST /api/plan with an EXPIRED Bearer -> 401 (seam rejects a forged/expired credential)", async () => {
    const res = await request(makeApp())
      .post("/api/plan")
      .set("Authorization", bearerHeader({ exp: NOW_SEC - 10 }))
      .send(validBody);
    expect(res.status).toBe(401);
    expect(res.body).toEqual({ error: "expired" });
  });

  it("POST /api/auth/register is reachable and issues a token", async () => {
    const res = await request(makeApp())
      .post("/api/auth/register")
      .send({ email: "compose@example.com", phone: null, password: "supersecret" });
    expect(res.status).toBe(201);
    expect(typeof res.body.token).toBe("string");
  });

  it("source check: requireUser is mounted ONLY on /api/itineraries, NEVER /api/plan", () => {
    const appSrc = readFileSync(
      fileURLToPath(new URL("./app.ts", import.meta.url)),
      "utf8",
    );
    // requireUser must appear (it guards the save routes)...
    expect(appSrc).toContain("requireUser");
    // ...but never on any /api/plan mount line (T-03-08 red line).
    const planLines = appSrc
      .split("\n")
      .filter((l) => l.includes("/api/plan"));
    expect(planLines.length).toBeGreaterThan(0);
    for (const line of planLines) expect(line).not.toContain("requireUser");
  });
});

describe("app composition: /api/itineraries forced-auth (T-08-08)", () => {
  it("GET /api/itineraries with NO Authorization -> 401 unauthenticated", async () => {
    const res = await request(makeApp()).get("/api/itineraries");
    expect(res.status).toBe(401);
    expect(res.body).toEqual({ error: "unauthenticated" });
  });

  it("GET /api/itineraries with a VALID Bearer -> 200 (guard passes, route runs)", async () => {
    const res = await request(makeApp())
      .get("/api/itineraries")
      .set("Authorization", bearerHeader());
    expect(res.status).toBe(200);
    expect(Array.isArray(res.body.itineraries)).toBe(true);
  });
});
