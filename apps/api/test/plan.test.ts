// POST /api/plan end-to-end tests against a DUCK-TYPED, mocked OpenAI client.
//
// The whole point of the buildApp(deps) factory is that these tests inject a fake
// `{ chat: { completions: { parse } } }` — ZERO real OpenAI calls, no API key, no
// network. The three tests pin the vertical slice's contract:
//   1. invalid input -> 400 (ItineraryInput.safeParse gate)
//   2. happy path     -> 200 with the model's itinerary
//   3. retry-then-fallback: model returns refusal BOTH times -> parse called
//      exactly twice, then core.buildItinerary fallback -> 200 (NEVER 500).
import { describe, it, expect, vi } from "vitest";
import request from "supertest";
import { buildApp } from "../src/app.js";
import { TEST_BOT_TOKEN, TEST_SESSION_SECRET, validTmaHeader } from "./helpers/tma.js";

// Duck-typed OpenAI fake: the api only ever touches `.chat.completions.parse`.
function fakeOpenAI(parse: unknown) {
  return { chat: { completions: { parse } } } as never;
}

describe("POST /api/plan", () => {
  // authSeam (Plan 05-01) now gates /api/plan: every request must carry a valid
  // `tma <initData>` header signed with the bot token injected via buildApp
  // ({ botToken }) (SF-01).
  it("400 on invalid input", async () => {
    const app = buildApp({
      openai: fakeOpenAI(vi.fn()),
      model: "test-model",
      botToken: TEST_BOT_TOKEN,
      sessionSecret: TEST_SESSION_SECRET,
    });
    // missing `days` and `pace` -> ItineraryInput.safeParse fails
    const res = await request(app)
      .post("/api/plan")
      .set("Authorization", validTmaHeader())
      .send({ destination: "Kyoto" });
    expect(res.status).toBe(400);
  });

  it("returns the model itinerary on the happy path", async () => {
    const good = {
      destination: "Kyoto",
      title: null,
      summary: null,
      days: [{ day: 1, area: null, summary: null, items: [] }],
    };
    const app = buildApp({
      model: "test-model",
      botToken: TEST_BOT_TOKEN,
      sessionSecret: TEST_SESSION_SECRET,
      openai: fakeOpenAI(
        vi.fn().mockResolvedValue({
          choices: [{ message: { refusal: null, parsed: good } }],
        }),
      ),
    });
    const res = await request(app)
      .post("/api/plan")
      .set("Authorization", validTmaHeader())
      .send({ destination: "Kyoto", days: 1, interests: ["food"], pace: "relaxed" });
    expect(res.status).toBe(200);
    expect(res.body.destination).toBe("Kyoto");
  });

  it("retries once then falls back to buildItinerary (never 500)", async () => {
    const parse = vi
      .fn()
      .mockResolvedValueOnce({ choices: [{ message: { refusal: "no", parsed: null } }] })
      .mockResolvedValueOnce({ choices: [{ message: { refusal: "no", parsed: null } }] });
    const app = buildApp({
      openai: fakeOpenAI(parse),
      model: "test-model",
      botToken: TEST_BOT_TOKEN,
      sessionSecret: TEST_SESSION_SECRET,
    });
    const res = await request(app)
      .post("/api/plan")
      .set("Authorization", validTmaHeader())
      .send({ destination: "Kyoto", days: 2, interests: ["food"], pace: "balanced" });
    expect(parse).toHaveBeenCalledTimes(2); // exactly one retry
    expect(res.status).toBe(200); // deterministic fallback, NOT 500
    expect(res.body.days.length).toBe(2); // proves core.buildItinerary ran
  });
});
