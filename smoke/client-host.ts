// smoke/client-host.ts — bundler/client-style TYPE-ONLY consumer of @roamy/core.
//
// This mirrors how the client shells (mobile/web/telegram, Phases 4–5) consume
// core: they import core's TYPES ONLY and reach behavior over HTTP — they never
// bundle core's runtime (avoids Metro/bundler coupling, PROJECT.md decision).
//
// Therefore this file uses `import type` exclusively. It proves the `types`-first
// `exports` map resolves core's `.d.ts` for a bundler/RN-style consumer. It
// compiles under strict TS but does NOT execute any core runtime.
import type { ItineraryT, ItineraryInputT, PlaceT } from "@roamy/core";

// A client-side helper typed purely against core's types. In a real shell the
// `Itinerary` value would arrive as JSON over HTTP from `@roamy/api`; here we
// only prove the types resolve and compose under strict TS.
export function renderDayCount(itinerary: ItineraryT): number {
  return itinerary.days.length;
}

export function firstPlaceName(places: PlaceT[]): string | null {
  return places[0]?.name ?? null;
}

export function describeRequest(input: ItineraryInputT): string {
  return `${input.destination} · ${input.days}d · ${input.pace}`;
}
