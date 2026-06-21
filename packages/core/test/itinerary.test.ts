import { describe, it, expect } from "vitest";
import { Itinerary, type ItineraryInputT, type PaceT } from "../src/schemas.js";
import { searchPlaces } from "../src/search.js";
import { buildItinerary } from "../src/itinerary.js";

function input(overrides: Partial<ItineraryInputT> = {}): ItineraryInputT {
  return {
    destination: "Tokyo",
    days: 3,
    interests: ["food", "culture"],
    pace: "balanced",
    ...overrides,
  };
}

const PACES: PaceT[] = ["relaxed", "balanced", "packed"];

describe("buildItinerary — deterministic day-by-day scheduler", () => {
  it("returns an object that passes Itinerary.parse()", () => {
    const result = buildItinerary(input());
    expect(Itinerary.parse(result)).toEqual(result);
  });

  it("works standalone (no places arg) by sourcing from searchPlaces", () => {
    const result = buildItinerary(input());
    expect(result.days.flatMap((d) => d.items).length).toBeGreaterThan(0);
  });

  it("emits exactly input.days day entries for a range of day counts", () => {
    for (const days of [1, 2, 3, 5, 7]) {
      const result = buildItinerary(input({ days }));
      expect(result.days.length).toBe(days);
      // day numbers are 1..days in order
      expect(result.days.map((d) => d.day)).toEqual(
        Array.from({ length: days }, (_, i) => i + 1),
      );
    }
  });

  it("is deterministic/idempotent — two identical calls are deeply equal", () => {
    expect(buildItinerary(input())).toEqual(buildItinerary(input()));
    const places = searchPlaces("Kyoto", { interests: ["nature"] });
    expect(buildItinerary(input({ destination: "Kyoto" }), places)).toEqual(
      buildItinerary(input({ destination: "Kyoto" }), places),
    );
  });

  it("every pace + day count produces a schema-valid Itinerary", () => {
    for (const pace of PACES) {
      for (const days of [1, 3, 5]) {
        const result = buildItinerary(input({ pace, days }));
        expect(Itinerary.parse(result)).toEqual(result);
        expect(result.days.length).toBe(days);
      }
    }
  });

  it("pace controls density: packed >= balanced >= relaxed items/day, with a strict difference", () => {
    const places = searchPlaces("Tokyo", { interests: ["food", "culture"] });
    const perDay = (pace: PaceT): number => {
      const it = buildItinerary(input({ pace, days: 3 }), places);
      return it.days[0]!.items.length;
    };
    const relaxed = perDay("relaxed");
    const balanced = perDay("balanced");
    const packed = perDay("packed");
    expect(packed).toBeGreaterThanOrEqual(balanced);
    expect(balanced).toBeGreaterThanOrEqual(relaxed);
    expect(packed).toBeGreaterThan(relaxed); // at least one strict difference
  });

  it("propagates type and tightened fields from source Place into items", () => {
    const result = buildItinerary(input({ days: 2 }));
    for (const day of result.days) {
      for (const item of day.items) {
        // type is a closed enum value
        expect(["sight", "food", "activity", "transport", "lodging", "other"]).toContain(
          item.type,
        );
        // durationMin is either an integer or null (propagated/normalized)
        expect(item.durationMin === null || Number.isInteger(item.durationMin)).toBe(true);
        // time slot is a non-empty string
        expect(typeof item.time).toBe("string");
        expect(item.time.length).toBeGreaterThan(0);
      }
    }
  });

  it("handles days larger than available places — still produces N valid days", () => {
    const result = buildItinerary(input({ days: 30, pace: "packed" }));
    expect(result.days.length).toBe(30);
    expect(Itinerary.parse(result)).toEqual(result);
  });

  it("handles days = 1", () => {
    const result = buildItinerary(input({ days: 1 }));
    expect(result.days.length).toBe(1);
    expect(result.days[0]!.items.length).toBeGreaterThan(0);
  });
});
