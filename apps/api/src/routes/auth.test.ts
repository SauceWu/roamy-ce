// Plan 06-03 Task 2 — /api/auth routes (register / login / telegram).
//
// Pins the AUTH-02/03 contract end-to-end via supertest + buildApp(deps):
//   - register: new email+password -> 201 { token } (token verifies to the new
//     user's sub); duplicate email -> 409; invalid body -> 400.
//   - login: correct creds -> 200 { token }; wrong password OR nonexistent user
//     -> SAME 401 message (user-enumeration resistant, T-06-11).
//   - telegram: valid initData -> 200 { token }, first call creates the user,
//     subsequent calls reuse it (SSO idempotent); invalid initData -> 401.
//   - no response body ever contains the session secret / password hash /
//     plaintext password / bot token (T-06-13).
import { describe, it, expect, vi } from "vitest";
import express from "express";
import request from "supertest";
import crypto from "node:crypto";
import { buildApp } from "../app.js";
import { makeAuthRouter } from "./auth.js";
import { errorMiddleware } from "../middleware/error.js";
import type { AccountStore } from "../auth/store.js";
import { verifySession } from "../auth/sign.js";
import { openDb } from "../db/client.js";
import { createItineraryRepo } from "../db/itineraries.js";

const SESSION_SECRET = "test-session-secret-0123456789";
const BOT_TOKEN = "test-bot-token:AA";

function fakeOpenAI() {
  return { chat: { completions: { parse: vi.fn() } } } as never;
}

// Fresh app per test -> isolated in-memory account store.
function makeApp() {
  return buildApp({
    openai: fakeOpenAI(),
    model: "test-model",
    botToken: BOT_TOKEN,
    sessionSecret: SESSION_SECRET,
    itineraryRepo: createItineraryRepo(openDb(":memory:")),
  });
}

// Build a valid Telegram initData query string for a given user id.
function makeInitData(userId: number, botToken = BOT_TOKEN): string {
  const params = new URLSearchParams({
    user: JSON.stringify({ id: userId, first_name: "TG" }),
    auth_date: String(Math.floor(Date.now() / 1000)),
  });
  const dataCheckString = [...params.entries()]
    .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))
    .map(([k, v]) => `${k}=${v}`)
    .join("\n");
  const secretKey = crypto.createHmac("sha256", "WebAppData").update(botToken).digest();
  const hash = crypto.createHmac("sha256", secretKey).update(dataCheckString).digest("hex");
  params.set("hash", hash);
  return params.toString();
}

const NOW_SEC = Math.floor(Date.now() / 1000);

describe("POST /api/auth/register", () => {
  it("201 { token } for a new email+password; token verifies to the new user", async () => {
    const app = makeApp();
    const res = await request(app)
      .post("/api/auth/register")
      .send({ email: "a@example.com", phone: null, password: "supersecret" });
    expect(res.status).toBe(201);
    expect(typeof res.body.token).toBe("string");
    const claims = verifySession(res.body.token, SESSION_SECRET, NOW_SEC);
    expect(claims.sub).toBeTruthy();
    expect(claims.iss).toBe("roamy-api");
  });

  it("409 for a duplicate email (no second account)", async () => {
    const app = makeApp();
    await request(app)
      .post("/api/auth/register")
      .send({ email: "dup@example.com", phone: null, password: "supersecret" });
    const res = await request(app)
      .post("/api/auth/register")
      .send({ email: "dup@example.com", phone: null, password: "supersecret" });
    expect(res.status).toBe(409);
    expect(res.body.token).toBeUndefined();
  });

  it("409 (not 500) when the store throws a uniqueness error at create time (TOCTOU)", async () => {
    // Simulate the concurrent-register race: the pre-flight findByEmail check
    // returns null (no dup seen yet), but createUser throws the store's
    // uniqueness error because a racing request already inserted the row.
    // The route must map this to 409, NOT let it bubble to a 500. (BL-01)
    const racingStore: AccountStore = {
      findByEmail: () => null,
      findByPhone: () => null,
      findByTelegramId: () => null,
      createUser: () => {
        throw new Error("email already registered");
      },
    };
    const app = express();
    app.use(express.json());
    app.use(
      "/api/auth",
      makeAuthRouter({ sessionSecret: SESSION_SECRET, store: racingStore }),
    );
    app.use(errorMiddleware);

    const res = await request(app)
      .post("/api/auth/register")
      .send({ email: "race@example.com", phone: null, password: "supersecret" });
    expect(res.status).toBe(409);
    expect(res.body).toEqual({ error: "already_registered" });
    expect(res.body.token).toBeUndefined();
  });

  it("400 for an invalid body (password too short)", async () => {
    const app = makeApp();
    const res = await request(app)
      .post("/api/auth/register")
      .send({ email: "b@example.com", phone: null, password: "short" });
    expect(res.status).toBe(400);
  });

  it("400 when neither email nor phone is provided", async () => {
    const app = makeApp();
    const res = await request(app)
      .post("/api/auth/register")
      .send({ email: null, phone: null, password: "supersecret" });
    expect(res.status).toBe(400);
  });

  it("never leaks secret / hash / plaintext in the response body", async () => {
    const app = makeApp();
    const res = await request(app)
      .post("/api/auth/register")
      .send({ email: "leak@example.com", phone: null, password: "supersecret" });
    const raw = JSON.stringify(res.body);
    expect(raw).not.toContain(SESSION_SECRET);
    expect(raw).not.toContain("supersecret");
    expect(raw).not.toContain("$argon2");
    expect(raw).not.toContain(BOT_TOKEN);
  });
});

describe("POST /api/auth/login", () => {
  it("200 { token } for correct credentials", async () => {
    const app = makeApp();
    await request(app)
      .post("/api/auth/register")
      .send({ email: "login@example.com", phone: null, password: "supersecret" });
    const res = await request(app)
      .post("/api/auth/login")
      .send({ email: "login@example.com", phone: null, password: "supersecret" });
    expect(res.status).toBe(200);
    expect(typeof res.body.token).toBe("string");
  });

  it("returns the SAME 401 for wrong password and for nonexistent user (anti-enumeration)", async () => {
    const app = makeApp();
    await request(app)
      .post("/api/auth/register")
      .send({ email: "real@example.com", phone: null, password: "supersecret" });

    const wrongPw = await request(app)
      .post("/api/auth/login")
      .send({ email: "real@example.com", phone: null, password: "wrongpassword" });
    const noUser = await request(app)
      .post("/api/auth/login")
      .send({ email: "ghost@example.com", phone: null, password: "supersecret" });

    expect(wrongPw.status).toBe(401);
    expect(noUser.status).toBe(401);
    expect(wrongPw.body).toEqual(noUser.body); // identical body, no existence leak
  });
});

describe("POST /api/auth/telegram", () => {
  it("200 { token } for valid initData; first call creates, second reuses (SSO)", async () => {
    const app = makeApp();
    const initData = makeInitData(777);

    const first = await request(app).post("/api/auth/telegram").send({ initData });
    expect(first.status).toBe(200);
    const firstClaims = verifySession(first.body.token, SESSION_SECRET, NOW_SEC);

    const second = await request(app)
      .post("/api/auth/telegram")
      .send({ initData: makeInitData(777) });
    expect(second.status).toBe(200);
    const secondClaims = verifySession(second.body.token, SESSION_SECRET, NOW_SEC);

    // Same Telegram user -> same account id (SSO idempotent, not a new account).
    expect(secondClaims.sub).toBe(firstClaims.sub);
  });

  it("401 for invalid (tampered) initData", async () => {
    const app = makeApp();
    const initData = makeInitData(888);
    const params = new URLSearchParams(initData);
    params.set("user", JSON.stringify({ id: 999 })); // tamper
    const res = await request(app)
      .post("/api/auth/telegram")
      .send({ initData: params.toString() });
    expect(res.status).toBe(401);
    expect(res.body.token).toBeUndefined();
  });

  it("never leaks bot token / secret in the response", async () => {
    const app = makeApp();
    const res = await request(app)
      .post("/api/auth/telegram")
      .send({ initData: "garbage" });
    const raw = JSON.stringify(res.body);
    expect(raw).not.toContain(BOT_TOKEN);
    expect(raw).not.toContain(SESSION_SECRET);
  });
});
