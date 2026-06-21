// SF-02 regression: the api must be able to start with ONLY OPENAI_* set — no
// TELEGRAM_BOT_TOKEN required. A non-Telegram (web-only / CI) deploy is valid.
//
// Two contracts are pinned here:
//   1. readEnv() does NOT throw when TELEGRAM_BOT_TOKEN is absent (it only
//      fail-fasts on the genuinely-required OPENAI_API_KEY / OPENAI_MODEL).
//   2. An app built with NO botToken still 401s a tma-authenticated request —
//      it cannot verify, so it must NOT silently pass.
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import request from "supertest";
import { readEnv } from "../src/env.js";
import { buildApp } from "../src/app.js";
import { validTmaHeader } from "./helpers/tma.js";

function fakeOpenAI(parse: unknown) {
  return { chat: { completions: { parse } } } as never;
}

describe("env custody (SF-02: TELEGRAM_BOT_TOKEN optional)", () => {
  const ORIGINAL = { ...process.env };
  beforeEach(() => {
    delete process.env.TELEGRAM_BOT_TOKEN;
    process.env.OPENAI_API_KEY = "sk-test-only";
    process.env.OPENAI_MODEL = "test-model";
    // SESSION_SECRET is required (Phase 6, AUTH-01) and must clear the 256-bit
    // (>=32 char) floor (SF-01) — set a long-enough value so these SF-02
    // (TELEGRAM_BOT_TOKEN optional) assertions exercise only the Telegram path.
    process.env.SESSION_SECRET = "0123456789abcdef0123456789abcdef"; // 32 chars
  });
  afterEach(() => {
    process.env = { ...ORIGINAL };
  });

  it("readEnv() succeeds with ONLY OPENAI_* set (no TELEGRAM_BOT_TOKEN)", () => {
    const env = readEnv();
    expect(env.OPENAI_API_KEY).toBe("sk-test-only");
    expect(env.OPENAI_MODEL).toBe("test-model");
    expect(env.TELEGRAM_BOT_TOKEN).toBeUndefined();
  });

  it("still fail-fasts when OPENAI_API_KEY is missing", () => {
    delete process.env.OPENAI_API_KEY;
    expect(() => readEnv()).toThrow(/OPENAI_API_KEY/);
  });

  it("fail-fasts when SESSION_SECRET is missing (AUTH-01, required)", () => {
    delete process.env.SESSION_SECRET;
    expect(() => readEnv()).toThrow(/SESSION_SECRET/);
  });

  it("fail-fasts when SESSION_SECRET is too short — < 32 chars (SF-01)", () => {
    process.env.SESSION_SECRET = "too-short-secret"; // 16 chars, below floor
    expect(() => readEnv()).toThrow(/SESSION_SECRET too short/);
  });

  it("a tma-authenticated request returns 401 when no bot token is configured", async () => {
    const env = readEnv();
    const app = buildApp({
      openai: fakeOpenAI(vi.fn()),
      model: env.OPENAI_MODEL,
      botToken: env.TELEGRAM_BOT_TOKEN, // undefined -> cannot verify
      sessionSecret: env.SESSION_SECRET,
    });
    const res = await request(app)
      .post("/api/plan")
      .set("Authorization", validTmaHeader())
      .send({ destination: "Kyoto", days: 1, interests: ["food"], pace: "relaxed" });
    expect(res.status).toBe(401);
    expect(res.body).toEqual({ error: "invalid_init_data" });
  });
});
