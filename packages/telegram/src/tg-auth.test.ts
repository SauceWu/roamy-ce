// RED-first unit tests for the Telegram silent-SSO exchange (AUTH-04 family).
//
// tg-auth turns the RAW initData (which the adapter already forwards) into a
// Bearer SESSION token by calling @roamy/api-client.telegramLogin ONCE, caches
// that token in module memory, and exposes a client-level Bearer provider for
// the protected save/list/delete calls to reuse.
//
// These tests:
//   - fake globalThis.Telegram.WebApp.initData (RAW) the way telegram-web-app.js
//     would populate it in a real webview;
//   - MOCK @roamy/api-client.telegramLogin so NO real network ever fires;
//   - prove the exchange is idempotent (one telegramLogin call per session),
//     graceful off-Telegram (no initData -> undefined no-op), and that the
//     provider returns a Bearer only AFTER a successful exchange.
//
// No real Telegram runtime, no network, zero secrets (no bot token anywhere).

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

// Mock the api-client network layer: telegramLogin is the ONLY network call
// tg-auth makes. We never hit a real /api/auth/telegram endpoint here.
const telegramLogin = vi.fn();
vi.mock("@roamy/api-client", () => ({
  telegramLogin: (...args: unknown[]) => telegramLogin(...args),
}));

import {
  clearTelegramToken,
  exchangeInitDataForToken,
  getTelegramBearerHeader,
} from "./tg-auth.js";
import type { TelegramWebApp } from "./tg-adapter.js";

const cfg = { baseUrl: "https://api.example.test" };

function setWebApp(initData: string | null): void {
  if (initData === null) {
    delete (globalThis as { Telegram?: unknown }).Telegram;
    return;
  }
  (globalThis as { Telegram?: { WebApp?: Partial<TelegramWebApp> } }).Telegram = {
    WebApp: { initData },
  };
}

beforeEach(() => {
  telegramLogin.mockReset();
  clearTelegramToken();
  setWebApp(null);
});

afterEach(() => {
  clearTelegramToken();
  setWebApp(null);
});

describe("exchangeInitDataForToken", () => {
  it("webview with initData -> calls telegramLogin ONCE and returns the Bearer token", async () => {
    setWebApp("user=alice&hash=abc");
    telegramLogin.mockResolvedValue({ token: "sess-123" });

    const token = await exchangeInitDataForToken(cfg);

    expect(token).toBe("sess-123");
    expect(telegramLogin).toHaveBeenCalledTimes(1);
    // The RAW initData is forwarded; cfg is passed straight through.
    expect(telegramLogin).toHaveBeenCalledWith({ initData: "user=alice&hash=abc" }, cfg);
    // After exchange, the client-level provider hands back the Bearer header.
    expect(getTelegramBearerHeader()).toEqual({ Authorization: "Bearer sess-123" });
  });

  it("is idempotent: repeated calls do NOT re-exchange (cached token reused)", async () => {
    setWebApp("user=alice&hash=abc");
    telegramLogin.mockResolvedValue({ token: "sess-123" });

    const first = await exchangeInitDataForToken(cfg);
    const second = await exchangeInitDataForToken(cfg);

    expect(first).toBe("sess-123");
    expect(second).toBe("sess-123");
    expect(telegramLogin).toHaveBeenCalledTimes(1);
  });

  it("concurrent calls before the first exchange settles share ONE telegramLogin (SF-01)", async () => {
    setWebApp("user=alice&hash=abc");
    // Defer the exchange so both calls launch while it's still in flight.
    let resolveLogin!: (v: { token: string }) => void;
    telegramLogin.mockReturnValueOnce(
      new Promise<{ token: string }>((resolve) => {
        resolveLogin = resolve;
      }),
    );

    const p1 = exchangeInitDataForToken(cfg);
    const p2 = exchangeInitDataForToken(cfg);

    resolveLogin({ token: "sess-concurrent" });
    const [t1, t2] = await Promise.all([p1, p2]);

    expect(t1).toBe("sess-concurrent");
    expect(t2).toBe("sess-concurrent");
    // The whole point of SF-01: only ONE POST /api/auth/telegram, not one per caller.
    expect(telegramLogin).toHaveBeenCalledTimes(1);
    expect(getTelegramBearerHeader()).toEqual({ Authorization: "Bearer sess-concurrent" });
  });

  it("no webview (initData absent) -> no-op returns undefined, never calls telegramLogin", async () => {
    setWebApp(null);

    const token = await exchangeInitDataForToken(cfg);

    expect(token).toBeUndefined();
    expect(telegramLogin).not.toHaveBeenCalled();
    expect(getTelegramBearerHeader()).toBeUndefined();
  });

  it("empty initData (webview present but no auth) -> no-op returns undefined", async () => {
    setWebApp("");

    const token = await exchangeInitDataForToken(cfg);

    expect(token).toBeUndefined();
    expect(telegramLogin).not.toHaveBeenCalled();
    expect(getTelegramBearerHeader()).toBeUndefined();
  });
});

describe("getTelegramBearerHeader", () => {
  it("returns undefined BEFORE any exchange (api-client treats it as not-logged-in)", () => {
    expect(getTelegramBearerHeader()).toBeUndefined();
  });

  it("returns Bearer AFTER a successful exchange, undefined again after clear", async () => {
    setWebApp("user=alice&hash=abc");
    telegramLogin.mockResolvedValue({ token: "sess-xyz" });

    await exchangeInitDataForToken(cfg);
    expect(getTelegramBearerHeader()).toEqual({ Authorization: "Bearer sess-xyz" });

    clearTelegramToken();
    expect(getTelegramBearerHeader()).toBeUndefined();
  });
});
