import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { registerSearchPlaces } from "./tools/search-places.js";
import { registerBuildItinerary } from "./tools/build-itinerary.js";
import { registerWidget } from "./widget/itinerary-card.js";

/**
 * Construct a fresh McpServer instance.
 *
 * In stateless Streamable HTTP mode a new server is built per request, so this
 * factory must be cheap and side-effect free.
 *
 * Extension points:
 *   - Plan 02 (wired below): the `search_places` and `build_itinerary` app tools.
 *   - Plan 03: register the itinerary-card widget resource
 *     (registerAppResource at ui://roamy/itinerary-card.html).
 */
export function buildServer(): McpServer {
  const server = new McpServer({
    name: "roamy-mcp-server",
    version: "0.1.0",
  });

  // --- Plan 02: read-only, idempotent tools backed by @roamy/core ---
  registerSearchPlaces(server);
  registerBuildItinerary(server);

  // --- Plan 03: itinerary-card widget resource (build_itinerary's resourceUri) ---
  registerWidget(server);

  return server;
}
