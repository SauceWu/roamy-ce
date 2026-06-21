// Pure shared view-model — the single place itinerary data becomes render-ready.
//
// Reused by the unified RNW app (Phase 4) and Telegram (Phase 5): time/duration/
// price formatting, day grouping, and the PlaceType -> {hue, icon, label} mapping
// are written ONCE here so no target reinvents presentation logic. This module is
// PURE: it imports only core TYPES (`import type`), has no RN/Expo/Node-only
// imports and no side effects, so it runs under the repo's vitest unchanged.
//
// Hues are the EXACT values from `04-UI-SPEC.md` (Color table) — do not invent
// colors. Icon names are Lucide icon identifiers the app maps to a component.
import type {
  ItineraryDayT,
  ItineraryItemT,
  ItineraryT,
  PlaceTypeT,
} from "@roamy/core";

/** Per-type presentation metadata: timeline node hue + Lucide icon + zh label. */
export interface TypeMeta {
  hue: string;
  iconName: string;
  label: string;
}

/**
 * Covers ALL 7 PlaceTypeT members. Hues are exactly from 04-UI-SPEC.md:
 *   sight = coral #FF4E45 · food #F2A93B · activity #3FA17E ·
 *   transport #3F8FE0 · rest #8C6FD4 · lodging #8C6FD4 · other #928B81
 */
export const typeMeta: Record<PlaceTypeT, TypeMeta> = {
  sight: { hue: "#FF4E45", iconName: "MapPin", label: "景点" },
  food: { hue: "#F2A93B", iconName: "Utensils", label: "餐饮" },
  activity: { hue: "#3FA17E", iconName: "Ticket", label: "活动" },
  transport: { hue: "#3F8FE0", iconName: "TramFront", label: "交通" },
  rest: { hue: "#8C6FD4", iconName: "Coffee", label: "休息" },
  lodging: { hue: "#8C6FD4", iconName: "BedDouble", label: "住宿" },
  other: { hue: "#928B81", iconName: "Sparkles", label: "其他" },
};

/**
 * Human duration label, or null when unknown.
 *   formatDuration(null) === null
 *   formatDuration(45)   === "45m"
 *   formatDuration(90)   === "1.5h"
 *   formatDuration(120)  === "2h"
 * Under 60 min -> minutes; 60+ -> hours rounded to one decimal, trailing ".0"
 * dropped (Number() normalizes 2.0 -> 2).
 */
export function formatDuration(min: number | null): string | null {
  if (min == null) return null;
  if (min < 60) return `${min}m`;
  const hours = Number((min / 60).toFixed(1));
  return `${hours}h`;
}

/** The price label, or null when the item has no price level. */
export function priceLabel(
  price: ItineraryItemT["priceLevel"],
): ItineraryItemT["priceLevel"] {
  return price ?? null;
}

/**
 * The itinerary's days, stable-sorted ascending by `day` for the DaySelector +
 * timeline. Returns a new array (does not mutate the input).
 */
export function groupByDay(itinerary: ItineraryT): ItineraryDayT[] {
  return [...itinerary.days].sort((a, b) => a.day - b.day);
}

/**
 * MOB-MAP-01 per-place deep link (behavior unchanged):
 * a Google Maps search URL for a single item — prefer `mapsQuery`, else
 * `lat,lng`, else null (nothing to navigate to). Used by the "导航" deeplink.
 */
export function mapsDeeplink(item: ItineraryItemT): string | null {
  if (item.mapsQuery) {
    return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(
      item.mapsQuery,
    )}`;
  }
  if (item.lat != null && item.lng != null) {
    return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(
      `${item.lat},${item.lng}`,
    )}`;
  }
  return null;
}

/**
 * MOB-MAP-01 per-day deep link: one Google Maps search URL spanning every
 * usable place in `day`, anchored on `destination`.
 *
 * Per item the query name is `mapsQuery` (if a non-empty string), else `title`
 * (if a non-empty string), else the item is skipped. The names are taken in the
 * day's item order and joined to `destination` (always front-loaded as a
 * geographic anchor) with ", ", then the whole string is URL-encoded.
 *
 * Returns null when the day yields no usable place name, so a shell can hide the
 * "本日地图" button gracefully.
 */
export function mapsDayDeeplink(
  day: ItineraryDayT,
  destination: string,
): string | null {
  const names: string[] = [];
  for (const it of day.items) {
    const name = it.mapsQuery?.trim() || it.title?.trim();
    if (name) names.push(name);
  }
  if (names.length === 0) return null;
  // destination may be an empty string (schema allows it) — drop it so the query
  // never starts with a stray leading comma.
  const anchor = destination.trim();
  const query = (anchor ? [anchor, ...names] : names).join(", ");
  return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(
    query,
  )}`;
}
