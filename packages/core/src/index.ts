// @roamy/core — public barrel.
//
// This package is the single deterministic core reused by every shell
// (api / mcp-server / mobile / web / telegram). It must stay PURE: zod only,
// no UI / network / host framework / LLM / Node built-ins (CORE-07).
//
// schemas (Place, ItineraryInput, Itinerary) added in Plan 02.
// searchPlaces + buildItinerary added in Plan 03.
// Those plans re-export from this barrel.
export * from "./schemas.js";
export * from "./search.js";
export * from "./itinerary.js";
