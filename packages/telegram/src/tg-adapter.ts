// Telegram WebApp adapter — THIN, client-only, zero secrets (TG-01).
//
// Roamy's Telegram Mini App reuses the Phase-4 Expo RNW web build (apps/app/dist)
// verbatim. This adapter is the only Telegram-specific code on the client: it
// drives the WebApp lifecycle (ready/expand), exposes theme info for mapping
// onto the existing UI tokens, optionally wires Back/Main buttons, and — the
// security pivot — hands the RAW `tg.initData` to `@roamy/api-client` via its
// existing `getAuthHeader()` seam as `Authorization: tma <raw>`.
//
// The client only TRANSPORTS initData; it never validates it and never holds a
// bot token. Validation + the bot-token secret live server-side only
// (Plan 01). Outside a Telegram webview (web/mobile shells) `window.Telegram`
// is undefined and every export degrades to a safe no-op.
//
// Source for the WebApp API symbols: core.telegram.org/bots/webapps (verbatim).

/** A minimal structural type for the Telegram WebApp runtime we depend on. */
export interface TelegramWebApp {
  /** Tell Telegram the Mini App is ready to be shown. */
  ready: () => void;
  /** Expand the Mini App to its maximum available height. */
  expand: () => void;
  /**
   * RAW init-data query string — the value the SERVER HMAC-validates.
   * This is what the auth header must carry, NOT `initDataUnsafe`.
   */
  initData: string;
  /** Convenience-parsed, UNTRUSTED view of initData. Never use for trust. */
  initDataUnsafe?: unknown;
  /** 'light' | 'dark' active color scheme. */
  colorScheme?: "light" | "dark";
  /** Theme params (bg_color/text_color/...) injected by the client. */
  themeParams?: Record<string, string>;
  BackButton?: {
    show: () => void;
    onClick: (cb: () => void) => void;
  };
  MainButton?: {
    setText: (text: string) => void;
    onClick: (cb: () => void) => void;
    show: () => void;
  };
}

/** Theme snapshot read from the runtime, for mapping onto existing UI tokens. */
export interface TelegramTheme {
  colorScheme: "light" | "dark";
  themeParams: Record<string, string>;
}

/** Handlers for the optional Back/Main button wiring. */
export interface ButtonHandlers {
  onBack: () => void;
  mainText: string;
  onMain: () => void;
}

/**
 * Probe the Telegram-injected runtime. Returns `undefined` everywhere except a
 * real Telegram webview (where telegram-web-app.js has populated the global),
 * which is what lets every export degrade gracefully.
 */
export function getWebApp(): TelegramWebApp | undefined {
  const tg = (globalThis as { Telegram?: { WebApp?: TelegramWebApp } }).Telegram;
  return tg?.WebApp;
}

/**
 * Drive the Mini App lifecycle: ready() + expand(). No-op outside a webview.
 * Theme can then be read via `readTelegramTheme()` and mapped onto UI tokens.
 */
export function initWebApp(): void {
  const tg = getWebApp();
  if (!tg) return;
  tg.ready();
  tg.expand();
}

/**
 * Read the active color scheme + theme params for mapping onto the existing
 * 04-UI-SPEC tokens (mapping only — the UI itself is the reused web build).
 * Returns `undefined` outside a webview.
 */
export function readTelegramTheme(): TelegramTheme | undefined {
  const tg = getWebApp();
  if (!tg) return undefined;
  return {
    colorScheme: tg.colorScheme ?? "light",
    themeParams: tg.themeParams ?? {},
  };
}

/**
 * The security pivot. Returns `{ Authorization: "tma <raw initData>" }` when a
 * non-empty RAW initData is present, else `undefined` (api-client treats an
 * absent header as a no-op — the v2 auth seam). The value is pure transport of
 * the client-injected initData: it NEVER contains a bot token or any secret.
 *
 * Pass this straight to api-client: `planItinerary(input, { baseUrl,
 * getAuthHeader: getTelegramAuthHeader })` — keeping the client shell-agnostic.
 */
export function getTelegramAuthHeader(): Record<string, string> | undefined {
  const tg = getWebApp();
  const initDataRaw = tg?.initData ?? "";
  return initDataRaw ? { Authorization: `tma ${initDataRaw}` } : undefined;
}

/**
 * Optionally wire Telegram's native Back/Main buttons to app callbacks.
 * No-op outside a webview (and tolerant of a runtime missing either button).
 */
export function wireButtons(handlers: ButtonHandlers): void {
  const tg = getWebApp();
  if (!tg) return;
  if (tg.BackButton) {
    tg.BackButton.show();
    tg.BackButton.onClick(handlers.onBack);
  }
  if (tg.MainButton) {
    tg.MainButton.setText(handlers.mainText);
    tg.MainButton.onClick(handlers.onMain);
    tg.MainButton.show();
  }
}
