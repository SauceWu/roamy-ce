// @roamy/api-client — public barrel.
//
// The single shared, pure-TypeScript network layer + view-model reused by the
// unified RNW app (Phase 4) and Telegram (Phase 5). Core is imported for TYPES
// ONLY — no core runtime (zod), no openai, no axios in this package's graph.
// The only secret stays server-side in `@roamy/api`; nothing secret lives here.
export {
  planItinerary,
  register,
  login,
  telegramLogin,
  saveItinerary,
  listItineraries,
  deleteItinerary,
} from "./client.js";
export type { SavedItinerary } from "./client.js";
export { resolveBaseUrl } from "./config.js";
export type { ApiClientConfig } from "./config.js";
export { ApiError } from "./errors.js";
export type { ApiErrorKind } from "./errors.js";
export {
  typeMeta,
  formatDuration,
  priceLabel,
  groupByDay,
  mapsDeeplink,
  mapsDayDeeplink,
} from "./view-model.js";
export type { TypeMeta } from "./view-model.js";
