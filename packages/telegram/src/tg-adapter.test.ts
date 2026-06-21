// RED-first unit tests for the Telegram WebApp adapter (TG-01, client side).
//
// The adapter is a THIN client-only shim over the runtime that Telegram injects
// (`window.Telegram.WebApp` via telegram-web-app.js). These tests fake that
// global to assert:
//   - initWebApp() drives ready()+expand() and reads theme when tg is present
//   - getTelegramAuthHeader() carries the RAW tg.initData (NOT initDataUnsafe)
//     as `Authorization: tma <raw>`, and never leaks any token/secret
//   - wireButtons() attaches Back/Main handlers when tg is present
//   - EVERY export degrades to a no-op (no throw) when tg is absent (web/mobile)
//
// No real Telegram runtime, no network, zero secrets.

import { afterEach, describe, expect, it, vi } from "vitest";
import {
  getTelegramAuthHeader,
  initWebApp,
  readTelegramTheme,
  wireButtons,
} from "./tg-adapter.js";
import type { TelegramWebApp } from "./tg-adapter.js";

// A spy-backed fake WebApp. `initData` is the RAW query string the server HMACs;
// `initDataUnsafe` is the convenience-parsed (untrusted) object the adapter must
// NOT use for the auth header — the test proves the header uses the raw string.
function makeFakeWebApp(overrides: Partial<TelegramWebApp> = {}): {
  webApp: TelegramWebApp;
  spies: {
    ready: ReturnType<typeof vi.fn>;
    expand: ReturnType<typeof vi.fn>;
    backShow: ReturnType<typeof vi.fn>;
    backOnClick: ReturnType<typeof vi.fn>;
    mainSetText: ReturnType<typeof vi.fn>;
    mainOnClick: ReturnType<typeof vi.fn>;
    mainShow: ReturnType<typeof vi.fn>;
  };
} {
  const spies = {
    ready: vi.fn(),
    expand: vi.fn(),
    backShow: vi.fn(),
    backOnClick: vi.fn(),
    mainSetText: vi.fn(),
    mainOnClick: vi.fn(),
    mainShow: vi.fn(),
  };
  const webApp: TelegramWebApp = {
    ready: spies.ready,
    expand: spies.expand,
    initData: "auth_date=1700000000&user=%7B%22id%22%3A42%7D&hash=deadbeef",
    initDataUnsafe: { user: { id: 42 } },
    colorScheme: "dark",
    themeParams: { bg_color: "#101010", text_color: "#ffffff" },
    BackButton: { show: spies.backShow, onClick: spies.backOnClick },
    MainButton: {
      setText: spies.mainSetText,
      onClick: spies.mainOnClick,
      show: spies.mainShow,
    },
    ...overrides,
  };
  return { webApp, spies };
}

function installTelegram(webApp: TelegramWebApp): void {
  (globalThis as { Telegram?: { WebApp: TelegramWebApp } }).Telegram = {
    WebApp: webApp,
  };
}

function removeTelegram(): void {
  delete (globalThis as { Telegram?: unknown }).Telegram;
}

afterEach(() => {
  removeTelegram();
  vi.restoreAllMocks();
});

describe("with the Telegram WebApp runtime present", () => {
  it("initWebApp() calls ready() then expand()", () => {
    const { webApp, spies } = makeFakeWebApp();
    installTelegram(webApp);

    initWebApp();

    expect(spies.ready).toHaveBeenCalledOnce();
    expect(spies.expand).toHaveBeenCalledOnce();
  });

  it("readTelegramTheme() maps colorScheme + themeParams from the runtime", () => {
    const { webApp } = makeFakeWebApp();
    installTelegram(webApp);

    const theme = readTelegramTheme();

    expect(theme).toEqual({
      colorScheme: "dark",
      themeParams: { bg_color: "#101010", text_color: "#ffffff" },
    });
  });

  it("getTelegramAuthHeader() returns `tma <RAW initData>` (not initDataUnsafe)", () => {
    const { webApp } = makeFakeWebApp();
    installTelegram(webApp);

    const header = getTelegramAuthHeader();

    expect(header).toEqual({ Authorization: `tma ${webApp.initData}` });
    // It MUST carry the raw query string, never the parsed unsafe object.
    expect(header?.Authorization).toContain("hash=deadbeef");
    expect(header?.Authorization).not.toContain("[object Object]");
  });

  it("getTelegramAuthHeader() never leaks a bot token or secret-shaped value", () => {
    const { webApp } = makeFakeWebApp();
    installTelegram(webApp);

    const header = getTelegramAuthHeader();
    const value = header?.Authorization ?? "";

    expect(value).not.toMatch(/TELEGRAM_BOT_TOKEN/);
    expect(value).not.toMatch(/\d{6,}:[A-Za-z0-9_-]{30,}/); // bot-token shape
    expect(value).not.toMatch(/sk-[A-Za-z0-9_-]{20,}/); // openai-key shape
  });

  it("wireButtons() attaches Back/Main handlers", () => {
    const { webApp, spies } = makeFakeWebApp();
    installTelegram(webApp);
    const onBack = vi.fn();
    const onMain = vi.fn();

    wireButtons({ onBack, mainText: "生成行程", onMain });

    expect(spies.backShow).toHaveBeenCalledOnce();
    expect(spies.backOnClick).toHaveBeenCalledWith(onBack);
    expect(spies.mainSetText).toHaveBeenCalledWith("生成行程");
    expect(spies.mainOnClick).toHaveBeenCalledWith(onMain);
    expect(spies.mainShow).toHaveBeenCalledOnce();
  });
});

describe("when initData is empty (opened outside a real session)", () => {
  it("getTelegramAuthHeader() returns undefined", () => {
    const { webApp } = makeFakeWebApp({ initData: "" });
    installTelegram(webApp);

    expect(getTelegramAuthHeader()).toBeUndefined();
  });
});

describe("without the Telegram runtime (web / mobile shells)", () => {
  it("getTelegramAuthHeader() returns undefined", () => {
    expect(getTelegramAuthHeader()).toBeUndefined();
  });

  it("initWebApp() degrades to a no-op and does not throw", () => {
    expect(() => initWebApp()).not.toThrow();
  });

  it("readTelegramTheme() returns undefined", () => {
    expect(readTelegramTheme()).toBeUndefined();
  });

  it("wireButtons() degrades to a no-op and does not throw", () => {
    expect(() =>
      wireButtons({ onBack: () => {}, mainText: "x", onMain: () => {} }),
    ).not.toThrow();
  });
});
