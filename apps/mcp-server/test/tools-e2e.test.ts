// Programmatic end-to-end proof (phase success criterion 1) — the automated
// stand-in for the manual MCP Inspector run (Plan Task 4).
//
// Boots the real `buildServer()`, pairs it with the SDK's in-memory transport,
// connects a `Client`, then exercises the full MCP surface: list both tools and
// CALL both tools, asserting:
//   - annotations: readOnlyHint:true / openWorldHint:false on each tool,
//   - structuredContent parses against the SAME core outputSchema the tool
//     declares (Place[] wrapper for search_places, Itinerary for build_itinerary),
//   - a text content block is present.
// Deterministic: core has no network / no Math.random / no Date.now.
import { describe, it, expect, beforeAll, afterAll } from "vitest";
import { z } from "zod";
import { Place, Itinerary } from "@roamy/core";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { InMemoryTransport } from "@modelcontextprotocol/sdk/inMemory.js";
import { buildServer } from "../src/server.js";

const SearchOutput = z.object({ places: z.array(Place) });

let client: Client;

beforeAll(async () => {
  const server = buildServer();
  const [clientTransport, serverTransport] =
    InMemoryTransport.createLinkedPair();
  client = new Client({ name: "roamy-e2e-test", version: "0.0.0" });
  await Promise.all([
    server.connect(serverTransport),
    client.connect(clientTransport),
  ]);
});

afterAll(async () => {
  await client.close();
});

describe("MCP tools e2e (success criterion 1)", () => {
  it("lists both tools with readOnlyHint:true / openWorldHint:false", async () => {
    const { tools } = await client.listTools();
    const names = tools.map((t) => t.name).sort();
    expect(names).toContain("search_places");
    expect(names).toContain("build_itinerary");

    for (const name of ["search_places", "build_itinerary"]) {
      const tool = tools.find((t) => t.name === name);
      expect(tool, `${name} should be registered`).toBeTruthy();
      expect(tool?.annotations?.readOnlyHint).toBe(true);
      expect(tool?.annotations?.openWorldHint).toBe(false);
    }
  });

  it("search_places returns { places: Place[] } structuredContent + text", async () => {
    const res = await client.callTool({
      name: "search_places",
      arguments: { query: "Kyoto" },
    });

    expect(() => SearchOutput.parse(res.structuredContent)).not.toThrow();
    const parsed = SearchOutput.parse(res.structuredContent);
    expect(parsed.places.length).toBeGreaterThan(0);

    const content = res.content as Array<{ type: string }>;
    expect(content[0]?.type).toBe("text");
  });

  it("build_itinerary returns a 3-day Itinerary structuredContent + text", async () => {
    const res = await client.callTool({
      name: "build_itinerary",
      arguments: {
        destination: "Kyoto",
        days: 3,
        interests: ["food"],
        pace: "relaxed",
      },
    });

    expect(() => Itinerary.parse(res.structuredContent)).not.toThrow();
    const itin = Itinerary.parse(res.structuredContent);
    expect(itin.days.length).toBe(3);
    expect(itin.destination).toBe("Kyoto");

    const content = res.content as Array<{ type: string }>;
    expect(content[0]?.type).toBe("text");
  });
});
