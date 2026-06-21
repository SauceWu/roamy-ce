import { registerAppTool } from "@modelcontextprotocol/ext-apps/server";
import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { Itinerary, ItineraryInput, buildItinerary } from "@roamy/core";
import { toToolResult } from "../result.js";
import { ITINERARY_CARD_URI } from "../widget/itinerary-card.js";

/**
 * Register the read-only, idempotent `build_itinerary` app tool.
 *
 * The handler validates the incoming args at the boundary
 * (`ItineraryInput.parse`), then calls `@roamy/core`'s pure `buildItinerary`
 * directly — no LLM, no network, no env. The output is re-validated with the
 * same schema (`Itinerary.parse(...)`) and the result is built only from that
 * parsed object via `toToolResult` (never spread), so no upstream/secret data
 * can reach the host (MCP-01 / MCP-06).
 *
 * `_meta.ui.resourceUri` points at the itinerary-card widget URI that Plan 03
 * registers — the literal string both sides must agree on (MCP-04).
 */
export function registerBuildItinerary(server: McpServer): void {
  registerAppTool(
    server,
    "build_itinerary",
    {
      title: "Build itinerary",
      description:
        "Deterministic day-by-day itinerary from destination/days/interests/pace. No network, no LLM — same input always returns the same plan.",
      inputSchema: ItineraryInput.shape,
      outputSchema: Itinerary.shape,
      annotations: {
        readOnlyHint: true,
        openWorldHint: false,
        destructiveHint: false,
        idempotentHint: true,
      },
      _meta: { ui: { resourceUri: ITINERARY_CARD_URI } },
    },
    async (args) => {
      const input = ItineraryInput.parse(args);
      const itin = Itinerary.parse(buildItinerary(input));
      return toToolResult(
        itin,
        `${itin.days.length}-day ${input.pace} plan for ${itin.destination}.`,
      );
    },
  );
}
