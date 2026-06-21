// Web TokenStore — backed by localStorage.
//
// SECURITY NOTE (T-09-05, threat disposition = ACCEPT for web v1): localStorage is readable by
// any JavaScript on the origin, so an XSS hole would leak this value. What is stored here is the
// USER'S OWN session token (a bearer credential they would type a password to obtain), NOT a
// system/server secret (the OPENAI_API_KEY / TELEGRAM_BOT_TOKEN never reach any client — those
// stay server-side). For web v1 this is an accepted tradeoff; the hardened path (HttpOnly,
// SameSite cookie set by the api) is a documented future improvement, not this phase.
//
// Metro resolves this file for the web target when a consumer imports `./tokenStore`.
import type { TokenStore } from './tokenStore';

const TOKEN_KEY = 'roamy.session.token';

export const tokenStore: TokenStore = {
  get: async () => {
    try {
      return globalThis.localStorage?.getItem(TOKEN_KEY) ?? null;
    } catch {
      // Private-mode / disabled storage — degrade to "no token" rather than crash.
      return null;
    }
  },
  set: async (token: string) => {
    try {
      globalThis.localStorage?.setItem(TOKEN_KEY, token);
    } catch {
      // Best-effort; an unavailable store just means no cross-reload persistence.
    }
  },
  clear: async () => {
    try {
      globalThis.localStorage?.removeItem(TOKEN_KEY);
    } catch {
      // no-op
    }
  },
};
