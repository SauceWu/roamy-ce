import { registerAppTool } from "@modelcontextprotocol/ext-apps/server";
import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { Place, searchPlaces } from "@roamy/core";
import { z } from "zod";
import { toToolResult } from "../result.js";

/** Tool input: a free-text place query. */
export const SearchInput = z.object({ query: z.string() });

/**
 * Tool output: the place list wrapped in an object — `structuredContent` must
 * be an object (Record<string, unknown>), never a bare array.
 */
export const SearchOutput = z.object({ places: z.array(Place) });

/**
 * Register the read-only, idempotent `search_places` app tool.
 *
 * The handler calls `@roamy/core`'s pure `searchPlaces` directly — no LLM, no
 * network, no env. Every field of the result is produced from the parsed core
 * output (`SearchOutput.parse(...)`), never spread, so no upstream/secret data
 * can reach the host (MCP-01 / MCP-06).
 *
 * v1 decision (RESEARCH Open Q2): `search_places` is model-only — it carries no
 * widget. `_meta.ui.visibility = ["model"]` and NO `resourceUri`. The itinerary
 * card widget belongs to `build_itinerary` only.
 */
export function registerSearchPlaces(server: McpServer): void {
  registerAppTool(
    server,
    "search_places",
    {
      title: "Search places",
      description:
        "Deterministic place search over built-in mock data. No network, no LLM — same query always returns the same places.",
      inputSchema: SearchInput.shape,
      outputSchema: SearchOutput.shape,
      annotations: {
        readOnlyHint: true,
        openWorldHint: false,
        destructiveHint: false,
        idempotentHint: true,
      },
      _meta: { ui: { visibility: ["model"] } },
    },
    async ({ query }) => {
      const out = SearchOutput.parse({ places: searchPlaces(query) });
      return toToolResult(out, `Found ${out.places.length} places for "${query}".`);
    },
  );
}
