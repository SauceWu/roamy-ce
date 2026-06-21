// Production-shell middleware tests (Plan 03-02) against the buildApp(deps)
// factory with a DUCK-TYPED, mocked OpenAI client — zero real API calls.
//
// Covers the five behaviors the middleware stack must guarantee:
//   1. GET /health -> 200 { status: "ok" }.
//   2. CORS: an allowed origin (localhost default) is reflected in
//      access-control-allow-origin; a disallowed origin is NOT.
//   3. Timeout: a tiny requestTimeoutMs with a slow injected parse yields 504,
//      with no unhandled double-send.
//   4. Error: an injected route throw is caught by errorMiddleware -> 500
//      { error: "Internal error" } with NO key / raw error text in the body.
//   5. Idempotency: two identical POST /api/plan requests (mocked OpenAI
//      returning the same parsed itinerary) yield equivalent 200 bodies with no
//      server-side state mutation.
import { describe, it, expect, vi } from "vitest";
import request from "supertest";
import { buildApp } from "../src/app.js";
import { TEST_BOT_TOKEN, TEST_SESSION_SECRET, validTmaHeader } from "./helpers/tma.js";

// Duck-typed OpenAI fake: the api only ever touches `.chat.completions.parse`.
function fakeOpenAI(parse: unknown) {
  return { chat: { completions: { parse } } } as never;
}

const validBody = {
  destination: "Kyoto",
  days: 1,
  interests: ["food"],
  pace: "relaxed" as const,
};

const goodItinerary = {
  destination: "Kyoto",
  title: null,
  summary: null,
  days: [{ day: 1, area: null, summary: null, items: [] }],
};

describe("middleware stack", () => {
  // authSeam (Plan 05-01) gates /api/plan; the bot token is injected via
  // buildApp({ botToken }) (SF-01) and POST tests carry a matching tma header.
  it("GET /health returns 200 { status: 'ok' }", async () => {
    const app = buildApp({ openai: fakeOpenAI(vi.fn()), model: "test-model", sessionSecret: TEST_SESSION_SECRET });
    const res = await request(app).get("/health");
    expect(res.status).toBe(200);
    expect(res.body).toEqual({ status: "ok" });
  });

  it("CORS reflects an allowed origin but not a disallowed one", async () => {
    const app = buildApp({ openai: fakeOpenAI(vi.fn()), model: "test-model", sessionSecret: TEST_SESSION_SECRET });

    const allowed = await request(app).get("/health").set("Origin", "http://localhost:8081");
    expect(allowed.headers["access-control-allow-origin"]).toBe("http://localhost:8081");

    const denied = await request(app).get("/health").set("Origin", "http://evil.example.com");
    expect(denied.headers["access-control-allow-origin"]).toBeUndefined();
  });

  it("returns 504 when the request exceeds the timeout window", async () => {
    // parse never resolves within the window -> the per-request guard fires.
    const slowParse = vi.fn(
      () => new Promise(() => {}) as Promise<unknown>,
    );
    const app = buildApp({
      openai: fakeOpenAI(slowParse),
      model: "test-model",
      requestTimeoutMs: 1,
      botToken: TEST_BOT_TOKEN,
      sessionSecret: TEST_SESSION_SECRET,
    });
    const res = await request(app)
      .post("/api/plan")
      .set("Authorization", validTmaHeader())
      .send(validBody);
    expect(res.status).toBe(504);
    expect(res.body).toEqual({ error: "Request timed out" });
  });

  it("maps an injected route error to a sanitized 500 (no key/raw error)", async () => {
    const secret = "sk-shouldNeverLeak-1234567890";
    const app = buildApp({
      openai: fakeOpenAI(vi.fn()),
      model: "test-model",
      botToken: TEST_BOT_TOKEN,
      sessionSecret: TEST_SESSION_SECRET,
      // throw from inside the ladder via a throwing searchPlaces injection
      searchPlaces: (() => {
        throw new Error(`upstream boom apiKey=${secret}`);
      }) as never,
    });
    const res = await request(app)
      .post("/api/plan")
      .set("Authorization", validTmaHeader())
      .send(validBody);
    expect(res.status).toBe(500);
    expect(res.body).toEqual({ error: "Internal error" });
    const raw = JSON.stringify(res.body);
    expect(raw).not.toContain(secret);
    expect(raw).not.toContain("boom");
  });

  it("is idempotent: two identical POSTs return equivalent bodies", async () => {
    const parse = vi.fn().mockResolvedValue({
      choices: [{ message: { refusal: null, parsed: goodItinerary } }],
    });
    const app = buildApp({
      openai: fakeOpenAI(parse),
      model: "test-model",
      botToken: TEST_BOT_TOKEN,
      sessionSecret: TEST_SESSION_SECRET,
    });
    const a = await request(app)
      .post("/api/plan")
      .set("Authorization", validTmaHeader())
      .send(validBody);
    const b = await request(app)
      .post("/api/plan")
      .set("Authorization", validTmaHeader())
      .send(validBody);
    expect(a.status).toBe(200);
    expect(b.status).toBe(200);
    expect(a.body).toEqual(b.body);
  });
});
