// @roamy/core — the domain contract.
//
// The single source of truth every shell imports: zod schemas + inferred types
// for Place, ItineraryInput, and Itinerary. Designed OpenAI-strict-compatible
// from the start (PITFALLS 3):
//   - optional fields are modeled with `.nullable()`, never `.optional()`
//   - no `.default()` and no `.passthrough()` anywhere
//   - every `type`/`pace`/`priceLevel` field is a CLOSED `z.enum`
// so that `z.toJSONSchema(Itinerary)` yields a JSON Schema OpenAI's strict
// Structured Outputs will accept (closed objects, every property in `required`).
//
// Naming convention: the bare identifier is the zod SCHEMA (e.g. `Place`);
// the `T`-suffixed identifier is the inferred TypeScript TYPE (e.g. `PlaceT`).
import { z } from "zod";

// ---------------------------------------------------------------------------
// Shared closed enums
// ---------------------------------------------------------------------------

/** Closed category enum — drives icons in later shells. */
export const PlaceType = z.enum([
  "sight",
  "food",
  "activity",
  "transport",
  "rest",
  "lodging",
  "other",
]);
export type PlaceTypeT = z.infer<typeof PlaceType>;

/** Closed price-level enum. */
export const PriceLevel = z.enum(["$", "$$", "$$$", "$$$$"]);
export type PriceLevelT = z.infer<typeof PriceLevel>;

/** Closed pace enum for itinerary generation. */
export const Pace = z.enum(["relaxed", "balanced", "packed"]);
export type PaceT = z.infer<typeof Pace>;

// ---------------------------------------------------------------------------
// Place
// ---------------------------------------------------------------------------

export const Place = z.object({
  id: z.string(),
  name: z.string(),
  type: PlaceType,
  address: z.string().nullable(),
  lat: z.number().nullable(),
  lng: z.number().nullable(),
  priceLevel: PriceLevel.nullable(),
  durationMin: z.number().int().nullable(),
});
export type PlaceT = z.infer<typeof Place>;

// ---------------------------------------------------------------------------
// ItineraryInput
// ---------------------------------------------------------------------------

export const ItineraryInput = z.object({
  destination: z.string(),
  days: z.number().int().positive(),
  interests: z.array(z.string()),
  // No `.default()` — the caller passes `pace` explicitly (CORE-03).
  pace: Pace,
});
export type ItineraryInputT = z.infer<typeof ItineraryInput>;

// ---------------------------------------------------------------------------
// Itinerary (with tightened item + day fields — CORE-04)
// ---------------------------------------------------------------------------

export const ItineraryItem = z.object({
  time: z.string(),
  title: z.string(),
  type: PlaceType,
  durationMin: z.number().int().nullable(),
  priceLevel: PriceLevel.nullable(),
  description: z.string().nullable(),
  // Raw coordinates for map pins (nullable — mock/LLM may not always supply them).
  lat: z.number().nullable(),
  lng: z.number().nullable(),
  mapsQuery: z.string().nullable(),
});
export type ItineraryItemT = z.infer<typeof ItineraryItem>;

export const ItineraryDay = z.object({
  day: z.number().int(),
  area: z.string().nullable(),
  summary: z.string().nullable(),
  items: z.array(ItineraryItem),
});
export type ItineraryDayT = z.infer<typeof ItineraryDay>;

export const Itinerary = z.object({
  destination: z.string(),
  title: z.string().nullable(),
  summary: z.string().nullable(),
  days: z.array(ItineraryDay),
});
export type ItineraryT = z.infer<typeof Itinerary>;
