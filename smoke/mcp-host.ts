// smoke/mcp-host.ts — MCP-style RUNTIME consumer of @roamy/core.
//
// This mirrors how `@roamy/mcp-server` (Phase 2) consumes core: the MCP tools
// call ONLY deterministic core logic — no LLM, no network, no secrets. The
// `build_itinerary` MCP tool's output is `buildItinerary`'s deterministic
// result directly (no LLM above it), so determinism is load-bearing here.
//
// We assert that by building twice and deep-equal comparing the two results.
// This file MUST NOT import any LLM SDK or network library (grep-gated by the
// plan's verify step — threat T-01-09).
import {
  buildItinerary,
  Itinerary,
  ItineraryInput,
  type ItineraryT,
} from "@roamy/core";

const input = ItineraryInput.parse({
  destination: "Lisbon",
  days: 2,
  interests: ["food", "viewpoints"],
  pace: "packed",
});

// No `places` argument and no secrets/network — core sources its own
// deterministic mock candidates internally (the MCP primary path).
const first: ItineraryT = buildItinerary(input);
const second: ItineraryT = buildItinerary(input);

Itinerary.parse(first);

if (JSON.stringify(first) !== JSON.stringify(second)) {
  throw new Error("buildItinerary is not deterministic across calls");
}

console.log("MCP_HOST_OK");
