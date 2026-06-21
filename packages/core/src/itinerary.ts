// @roamy/core — buildItinerary (real deterministic day-by-day scheduler).
//
// This is load-bearing TWICE (ARCHITECTURE): it is the MCP server's PRIMARY
// output (no LLM safety net above it) and the api's deterministic FALLBACK.
// So it must be a genuine scheduler, NOT a stub: it distributes ranked places
// across `input.days`, varies item density by `input.pace`, assigns plausible
// time slots, and fills day-level area/summary — all as a pure function of its
// inputs (no Math.random, no Date.now, no Node/network/LLM — CORE-06/CORE-07).
//
// The constructed object is validated with `Itinerary.parse()` before return,
// so buildItinerary can NEVER emit an invalid Itinerary (threat T-01-05).
import {
  Itinerary,
  type ItineraryInputT,
  type ItineraryT,
  type ItineraryItemT,
  type ItineraryDayT,
  type PlaceT,
  type PaceT,
} from "./schemas.js";
import { searchPlaces } from "./search.js";

/** Items per day by pace. packed >= balanced >= relaxed (strictly increasing). */
const ITEMS_PER_DAY: Record<PaceT, number> = {
  relaxed: 2,
  balanced: 3,
  packed: 5,
};

/**
 * Deterministic time slots. The Nth item of a day gets SLOTS[N], wrapping with
 * a "+1" day-part suffix past the base set so even very packed days stay
 * readable and stable.
 */
const SLOTS = ["09:00", "11:00", "13:00", "15:00", "17:00", "19:00", "21:00"] as const;

function slotFor(indexInDay: number): string {
  if (indexInDay < SLOTS.length) return SLOTS[indexInDay]!;
  // Past the base slots, keep deterministic late-evening offsets.
  const extra = indexInDay - SLOTS.length + 1;
  return `${21 + extra}:00`;
}

/**
 * Map a source Place to an itinerary item. Tightened fields propagate; where
 * the source lacks them they normalize to null. `time` is the day-relative
 * slot. Pure — no external state.
 */
function toItem(place: PlaceT, time: string): ItineraryItemT {
  return {
    time,
    title: place.name,
    type: place.type,
    durationMin: place.durationMin,
    priceLevel: place.priceLevel,
    description: place.address,
    // Raw coordinates propagate from the source place for map pins.
    lat: place.lat,
    lng: place.lng,
    // mapsQuery lets shells deep-link to a map; derived deterministically.
    mapsQuery: place.name,
  };
}

/**
 * Compute a day's `area` deterministically: the most common item type that
 * day, rendered as a human label. Ties resolved by first-seen order (stable).
 */
function dayArea(items: ItineraryItemT[]): string | null {
  if (items.length === 0) return null;
  const counts = new Map<string, number>();
  for (const it of items) counts.set(it.type, (counts.get(it.type) ?? 0) + 1);
  let best = items[0]!.type;
  let bestN = 0;
  for (const it of items) {
    const n = counts.get(it.type)!;
    if (n > bestN) {
      bestN = n;
      best = it.type;
    }
  }
  const label: Record<string, string> = {
    sight: "Sightseeing",
    food: "Food & Dining",
    activity: "Activities",
    transport: "Getting Around",
    lodging: "Stay",
    other: "Exploring",
  };
  return label[best] ?? "Exploring";
}

/** Compute a deterministic one-line day summary from its items. */
function daySummary(dayNumber: number, items: ItineraryItemT[], destination: string): string {
  if (items.length === 0) {
    return `Day ${dayNumber} in ${destination}: a free day to explore at your own pace.`;
  }
  const names = items.map((it) => it.title.split(",")[0]!.trim());
  return `Day ${dayNumber} in ${destination}: ${names.join(" → ")}.`;
}

/**
 * Build a real, deterministic, pace-aware day-by-day itinerary.
 *
 * @param input  destination, days, interests, pace (zod ItineraryInput)
 * @param places optional candidate places; if omitted, sourced from the
 *               built-in deterministic `searchPlaces` so the function is usable
 *               standalone (critical for the MCP path).
 * @returns a schema-valid {@link Itinerary} with exactly `input.days` days.
 */
export function buildItinerary(input: ItineraryInputT, places?: PlaceT[]): ItineraryT {
  const { destination, days, interests, pace } = input;

  // Candidate pool: caller-supplied or sourced deterministically.
  const pool: PlaceT[] =
    places ?? searchPlaces(destination, { interests });

  const perDay = ITEMS_PER_DAY[pace];

  // Distribute places across days via deterministic chunking. Each day pulls up
  // to `perDay` items from the pool by index; when the pool is exhausted we
  // wrap around so larger day counts still yield (lighter, repeat-tolerant)
  // valid days. With an empty pool, days are simply free days.
  const dayEntries: ItineraryDayT[] = [];
  let cursor = 0;
  for (let d = 0; d < days; d++) {
    const items: ItineraryItemT[] = [];
    for (let k = 0; k < perDay; k++) {
      if (pool.length === 0) break;
      const place = pool[cursor % pool.length]!;
      cursor++;
      items.push(toItem(place, slotFor(k)));
    }
    dayEntries.push({
      day: d + 1,
      area: dayArea(items),
      summary: daySummary(d + 1, items, destination),
      items,
    });
  }

  const itinerary: ItineraryT = {
    destination,
    title: `${days}-Day ${pace} Itinerary for ${destination}`,
    summary:
      interests.length > 0
        ? `A ${pace} ${days}-day trip to ${destination} focused on ${interests.join(", ")}.`
        : `A ${pace} ${days}-day trip to ${destination}.`,
    days: dayEntries,
  };

  // Never emit an invalid Itinerary (threat T-01-05).
  return Itinerary.parse(itinerary);
}
