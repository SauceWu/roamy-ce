// Public surface of @roamy/telegram — the thin Telegram WebApp adapter.
//
// ── Two auth strategies, two scopes (SF-02 — read before wiring a call) ───────
//
// This package exports TWO different Telegram auth header providers. They are
// NOT interchangeable; picking the wrong one for a protected route fails with a
// SILENT 401 (no compile error), so choose deliberately:
//
//   getTelegramAuthHeader  (from tg-adapter)
//     → sends `Authorization: tma <raw initData>`. The server HMAC-validates the
//       initData but does NOT set `req.user`. requireUser therefore REJECTS it.
//     → Use ONLY for the anonymous `/api/plan` endpoint (no `req.user` needed).
//
//   exchangeInitDataForToken + getTelegramBearerHeader  (from tg-auth)
//     → exchangeInitDataForToken trades the raw initData for a Roamy Bearer
//       session token (once, idempotent); getTelegramBearerHeader then sends
//       `Authorization: Bearer <token>`, which DOES set `req.user`.
//     → REQUIRED for every protected route (save / list / delete itineraries):
//       call exchangeInitDataForToken first, then wire getTelegramBearerHeader
//       as the api-client getAuthHeader provider.
//
// Rule of thumb: anonymous /api/plan → `getTelegramAuthHeader`; anything behind
// requireUser → exchange first, then `getTelegramBearerHeader`.
// ─────────────────────────────────────────────────────────────────────────────

export {
  initWebApp,
  readTelegramTheme,
  /**
   * `Authorization: tma <raw initData>` — anonymous `/api/plan` ONLY. Does NOT
   * set `req.user`; protected routes (requireUser) will 401. For protected
   * routes use `exchangeInitDataForToken` + `getTelegramBearerHeader` instead.
   */
  getTelegramAuthHeader,
  wireButtons,
} from "./tg-adapter.js";
export type {
  TelegramWebApp,
  TelegramTheme,
  ButtonHandlers,
} from "./tg-adapter.js";
// Telegram silent SSO: exchange RAW initData for a Roamy Bearer session token
// (once, idempotent) + the client-level Bearer provider for protected calls.
// This is the ONLY strategy that works for save / list / delete (sets req.user).
export {
  exchangeInitDataForToken,
  getTelegramBearerHeader,
  clearTelegramToken,
} from "./tg-auth.js";
