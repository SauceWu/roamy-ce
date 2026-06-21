// smoke/node-host.ts — Node/api-style RUNTIME consumer of @roamy/core.
//
// This mirrors how `@roamy/api` (Phase 3) consumes core: it imports the
// compiled RUNTIME from the package specifier `@roamy/core` (never a relative
// path into packages/core/src), calls searchPlaces + buildItinerary, and
// validates the result with the exported Itinerary zod schema.
//
// Resolution note: `smoke/` is intentionally NOT a workspace member, so
// `@roamy/core` resolves via the hoisted root `node_modules/@roamy/core`
// symlink → packages/core, whose `exports` map points at `dist/`. This proves
// cross-host packaging (PITFALLS 6) for the Node/api host style.
import {
  searchPlaces,
  buildItinerary,
  Itinerary,
  ItineraryInput,
  type ItineraryT,
} from "@roamy/core";

const input = ItineraryInput.parse({
  destination: "Kyoto",
  days: 3,
  interests: ["food", "temples"],
  pace: "balanced",
});

const places = searchPlaces(input.destination, { interests: input.interests });
const itinerary: ItineraryT = buildItinerary(input, places);

// Re-validate through the exported schema — proves the runtime contract holds
// across the package boundary, not just inside core.
Itinerary.parse(itinerary);

if (itinerary.days.length !== input.days) {
  throw new Error(
    `expected ${input.days} days, got ${itinerary.days.length}`,
  );
}

console.log(`NODE_HOST_OK ${itinerary.days.length}`);
