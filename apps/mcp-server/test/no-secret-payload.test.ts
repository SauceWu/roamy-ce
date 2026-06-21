// MCP-06 / T-02-03 / T-02-05 — payload-shape + no-secret-dep guard.
//
// Proves the security boundary WITHOUT a live transport, by driving the same
// building blocks the tool handlers use: `toToolResult`, the `SearchOutput`
// schema, and the pure core functions. The host-visible result must contain
// ONLY `{ structuredContent, content }`, every field must come from the schema,
// and no secret / `openai` dep / `process.env` may appear anywhere.
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";
import { describe, it, expect } from "vitest";
import {
  Place,
  Itinerary,
  searchPlaces,
  buildItinerary,
} from "@roamy/core";
import { toToolResult, type ToolResult } from "../src/result.js";
import { SearchOutput } from "../src/tools/search-places.js";

const here = dirname(fileURLToPath(import.meta.url));
const pkgRoot = join(here, "..");

// Reproduce each tool's result exactly as its handler builds it.
function searchResult(query: string): ToolResult {
  const out = SearchOutput.parse({ places: searchPlaces(query) });
  return toToolResult(out, `Found ${out.places.length} places for "${query}".`);
}

function itineraryResult(): ToolResult {
  const input = {
    destination: "Kyoto",
    days: 3,
    interests: ["food"],
    pace: "relaxed" as const,
  };
  const itin = Itinerary.parse(buildItinerary(input));
  return toToolResult(itin, `${itin.days.length}-day ${input.pace} plan for ${itin.destination}.`);
}

describe("no-secret payload shape (MCP-06)", () => {
  it("1. toToolResult returns exactly {structuredContent, content} — no _meta, no extra keys", () => {
    const r = toToolResult({ a: 1 }, "x");
    expect(Object.keys(r).sort()).toEqual(["content", "structuredContent"]);
    expect(r.content).toEqual([{ type: "text", text: "x" }]);
  });

  it("2. search_places structuredContent is exactly { places }, each place ⊆ Place keys", () => {
    const r = searchResult("Kyoto");
    expect(Object.keys(r).sort()).toEqual(["content", "structuredContent"]);
    expect(Object.keys(r.structuredContent)).toEqual(["places"]);
    expect(r.content[0].type).toBe("text");

    const placeKeys = new Set(Object.keys(Place.shape));
    const places = (r.structuredContent as { places: unknown[] }).places;
    expect(places.length).toBeGreaterThan(0);
    for (const place of places) {
      // Every place validates against Place, and carries no extra/leaked field.
      expect(() => Place.parse(place)).not.toThrow();
      for (const key of Object.keys(place as object)) {
        expect(placeKeys.has(key)).toBe(true);
      }
    }
  });

  it("3. build_itinerary structuredContent parses as Itinerary with exactly the schema's top-level keys", () => {
    const r = itineraryResult();
    expect(Object.keys(r).sort()).toEqual(["content", "structuredContent"]);
    expect(() => Itinerary.parse(r.structuredContent)).not.toThrow();
    expect(Object.keys(r.structuredContent).sort()).toEqual(
      Object.keys(Itinerary.shape).sort(),
    );
    const days = (r.structuredContent as { days: unknown[] }).days;
    expect(days.length).toBe(3);
  });

  it("4a. no `openai` in package.json deps/devDeps", () => {
    const pkg = JSON.parse(readFileSync(join(pkgRoot, "package.json"), "utf8")) as {
      dependencies?: Record<string, string>;
      devDependencies?: Record<string, string>;
    };
    const all = { ...(pkg.dependencies ?? {}), ...(pkg.devDependencies ?? {}) };
    expect(Object.keys(all)).not.toContain("openai");
  });

  it("4b. tool source files reference no `process.env`", () => {
    const files = [
      "src/result.ts",
      "src/tools/search-places.ts",
      "src/tools/build-itinerary.ts",
    ];
    for (const rel of files) {
      const src = readFileSync(join(pkgRoot, rel), "utf8");
      expect(src.includes("process.env")).toBe(false);
    }
  });

  it("5. serialized results contain no secret-ish substring", () => {
    const serialized = JSON.stringify([searchResult("Kyoto"), itineraryResult()]);
    for (const pattern of ["sk-", "OPENAI", "API_KEY"]) {
      expect(serialized.includes(pattern)).toBe(false);
    }
  });
});
