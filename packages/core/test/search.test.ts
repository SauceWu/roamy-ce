import { describe, it, expect } from "vitest";
import { Place } from "../src/schemas.js";
import { searchPlaces, type SearchDeps } from "../src/search.js";

describe("searchPlaces — mock data source", () => {
  it("returns a non-empty Place[] for a query, all schema-valid", () => {
    const results = searchPlaces("Tokyo");
    expect(Array.isArray(results)).toBe(true);
    expect(results.length).toBeGreaterThan(0);
    for (const place of results) {
      // throws if invalid — proves every element is a real Place
      expect(Place.parse(place)).toEqual(place);
    }
  });

  it("is deterministic — same query returns deeply-equal results", () => {
    expect(searchPlaces("Tokyo")).toEqual(searchPlaces("Tokyo"));
    expect(searchPlaces("Paris", { limit: 5 })).toEqual(
      searchPlaces("Paris", { limit: 5 }),
    );
  });

  it("varies results by query (query-relevant, not a fixed list)", () => {
    const tokyo = searchPlaces("Tokyo");
    const paris = searchPlaces("Paris");
    // ids are namespaced by query, so the sets differ
    expect(tokyo.map((p) => p.id)).not.toEqual(paris.map((p) => p.id));
  });

  it("produces varied Place shapes (mix of types, some null extras)", () => {
    const results = searchPlaces("Tokyo");
    const types = new Set(results.map((p) => p.type));
    expect(types.size).toBeGreaterThan(1); // more than one category

    // at least one item with a concrete durationMin, and at least one null
    expect(results.some((p) => p.durationMin !== null)).toBe(true);
    expect(results.some((p) => p.durationMin === null)).toBe(true);
  });

  it("honors opts.limit", () => {
    const two = searchPlaces("Tokyo", { limit: 2 });
    expect(two.length).toBe(2);
  });

  it("delegates to an injected deps.source (the future-network seam)", () => {
    const custom: Place[] = [
      {
        id: "x1",
        name: "Injected Place",
        type: "sight",
        address: null,
        lat: null,
        lng: null,
        priceLevel: null,
        durationMin: 60,
      },
    ];
    const source: NonNullable<SearchDeps["source"]> = () => custom;
    const results = searchPlaces("anywhere", { deps: { source } });
    expect(results).toEqual(custom);
  });

  it("passes query + opts through to the injected source", () => {
    let seenQuery = "";
    let seenLimit: number | undefined;
    const source: NonNullable<SearchDeps["source"]> = (query, opts) => {
      seenQuery = query;
      seenLimit = opts?.limit;
      return [];
    };
    searchPlaces("Kyoto", { limit: 3, deps: { source } });
    expect(seenQuery).toBe("Kyoto");
    expect(seenLimit).toBe(3);
  });
});
