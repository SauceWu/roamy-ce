// Telegram silent SSO — initData -> Bearer session token (AUTH-04 family).
//
// In a Telegram Mini App the user is ALREADY authenticated to Telegram, so we
// give them a Roamy session without a login screen: take the RAW initData the
// adapter already forwards, exchange it ONCE for a Roamy Bearer session token
// via `@roamy/api-client.telegramLogin`, cache that token in module memory, and
// expose a CLIENT-LEVEL Bearer provider (`getTelegramBearerHeader`) for the
// protected save/list/delete calls to reuse.
//
// Security boundary (project constraint + threat T-09-09):
//   - This file holds NO bot token and NO secret. It only TRANSPORTS the
//     client-injected RAW initData to the server (via telegramLogin), which
//     HMAC-validates it with the bot token SERVER-SIDE. The bot token never
//     reaches the client.
//   - The cached value is the user's OWN opaque session token (runtime value,
//     not a system secret) held only in memory.
//
// Network is NEVER re-implemented here: telegramLogin is the single network
// layer (`@roamy/api-client`). Off-Telegram (no initData) every export degrades
// to a safe no-op, exactly like the rest of the adapter.

import { telegramLogin } from "@roamy/api-client";
import type { ApiClientConfig } from "@roamy/api-client";
import { getWebApp } from "./tg-adapter.js";

// Module-level in-memory cache of the exchanged Roamy session token. Lives only
// for the lifetime of the webview; never persisted, never logged.
let currentToken: string | undefined;

// In-flight de-dupe (SF-01): the `currentToken` guard only covers a COMPLETED
// exchange. Two concurrent callers (e.g. SSO init + first protected call) would
// both see `currentToken === undefined` and both POST /api/auth/telegram. We
// memoize the pending promise so concurrent calls share ONE exchange, and clear
// it once it settles (so a failed exchange can be retried).
let exchangePromise: Promise<string | undefined> | undefined;

/**
 * Exchange the RAW Telegram initData for a Roamy Bearer session token, ONCE.
 *
 * - Outside a Telegram webview (no `window.Telegram.WebApp`) or when initData is
 *   empty -> returns `undefined` (no-op; the user is simply not Telegram-authed,
 *   matching the adapter's graceful-degrade contract).
 * - First call inside a webview -> POSTs the RAW initData to the server via
 *   `telegramLogin`, caches the returned token, and returns it.
 * - Subsequent calls in the same session -> return the cached token WITHOUT
 *   hitting the network again (idempotent; one exchange per session).
 * - CONCURRENT calls before the first exchange settles -> share the single
 *   in-flight exchange (one POST /api/auth/telegram), not one per caller (SF-01).
 *
 * The bot token never appears here — only the RAW initData is forwarded.
 */
export async function exchangeInitDataForToken(
  cfg: ApiClientConfig,
): Promise<string | undefined> {
  if (currentToken) return currentToken;
  if (exchangePromise) return exchangePromise; // join the in-flight exchange

  const initData = getWebApp()?.initData ?? "";
  if (!initData) return undefined; // off-Telegram / no auth -> no-op

  exchangePromise = telegramLogin({ initData }, cfg)
    .then(({ token }) => {
      currentToken = token;
      return token;
    })
    .finally(() => {
      // Clear the in-flight handle once settled: a success leaves `currentToken`
      // cached (fast path), a failure lets the next call retry from scratch.
      exchangePromise = undefined;
    });

  return exchangePromise;
}

/**
 * Client-level Bearer provider for `@roamy/api-client`'s `getAuthHeader` seam.
 * Returns `{ Authorization: "Bearer <token>" }` once a token has been exchanged,
 * else `undefined` (api-client treats an absent header as not-logged-in — a
 * protected call still fires and the server's 401 surfaces, never swallowed).
 *
 * Wire it once: `planItinerary(input, { baseUrl, getAuthHeader: getTelegramBearerHeader })`.
 */
export function getTelegramBearerHeader(): Record<string, string> | undefined {
  return currentToken ? { Authorization: `Bearer ${currentToken}` } : undefined;
}

/** Clear the cached session token AND any in-flight exchange (logout / test isolation). */
export function clearTelegramToken(): void {
  currentToken = undefined;
  exchangePromise = undefined;
}
