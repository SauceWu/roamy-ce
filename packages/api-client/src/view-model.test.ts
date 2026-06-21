import { describe, expect, it } from "vitest";
import type { ItineraryDayT, ItineraryItemT, ItineraryT, PlaceTypeT } from "@roamy/core";
import {
  formatDuration,
  groupByDay,
  mapsDayDeeplink,
  mapsDeeplink,
  priceLabel,
  typeMeta,
} from "./view-model.js";

const item = (over: Partial<ItineraryItemT> = {}): ItineraryItemT => ({
  time: "09:00",
  title: "Place",
  type: "sight",
  durationMin: null,
  priceLevel: null,
  description: null,
  lat: null,
  lng: null,
  mapsQuery: null,
  ...over,
});

const day = (over: Partial<ItineraryDayT> = {}): ItineraryDayT => ({
  day: 1,
  area: null,
  summary: null,
  items: [],
  ...over,
});

describe("typeMeta", () => {
  const allTypes: PlaceTypeT[] = [
    "sight",
    "food",
    "activity",
    "transport",
    "rest",
    "lodging",
    "other",
  ];

  it("covers all 7 PlaceTypeT members", () => {
    expect(Object.keys(typeMeta).sort()).toEqual([...allTypes].sort());
  });

  it("uses the exact UI-SPEC hues", () => {
    expect(typeMeta.sight.hue).toBe("#FF4E45");
    expect(typeMeta.food.hue).toBe("#F2A93B");
    expect(typeMeta.activity.hue).toBe("#3FA17E");
    expect(typeMeta.transport.hue).toBe("#3F8FE0");
    expect(typeMeta.rest.hue).toBe("#8C6FD4");
    expect(typeMeta.lodging.hue).toBe("#8C6FD4");
    expect(typeMeta.other.hue).toBe("#928B81");
  });

  it("gives every type a non-empty iconName and label", () => {
    for (const t of allTypes) {
      expect(typeMeta[t].iconName.length).toBeGreaterThan(0);
      expect(typeMeta[t].label.length).toBeGreaterThan(0);
    }
  });
});

describe("formatDuration", () => {
  it("returns null for null", () => {
    expect(formatDuration(null)).toBeNull();
  });
  it("formats sub-hour as minutes", () => {
    expect(formatDuration(45)).toBe("45m");
  });
  it("formats 90 as 1.5h", () => {
    expect(formatDuration(90)).toBe("1.5h");
  });
  it("formats whole hours without a trailing .0", () => {
    expect(formatDuration(120)).toBe("2h");
    expect(formatDuration(60)).toBe("1h");
  });
});

describe("priceLabel", () => {
  it("returns the price level or null", () => {
    expect(priceLabel("$$")).toBe("$$");
    expect(priceLabel(null)).toBeNull();
  });
});

describe("groupByDay", () => {
  it("returns days sorted ascending by day, without mutating the input", () => {
    const itinerary: ItineraryT = {
      destination: "Kyoto",
      title: null,
      summary: null,
      days: [
        { day: 3, area: null, summary: null, items: [] },
        { day: 1, area: null, summary: null, items: [] },
        { day: 2, area: null, summary: null, items: [] },
      ],
    };
    const sorted = groupByDay(itinerary);
    expect(sorted.map((d) => d.day)).toEqual([1, 2, 3]);
    // original order preserved (no mutation)
    expect(itinerary.days.map((d) => d.day)).toEqual([3, 1, 2]);
  });
});

describe("mapsDeeplink", () => {
  it("prefers mapsQuery (URL-encoded)", () => {
    expect(mapsDeeplink(item({ mapsQuery: "Kyoto Tower" }))).toBe(
      "https://www.google.com/maps/search/?api=1&query=Kyoto%20Tower",
    );
  });
  it("falls back to lat,lng when no mapsQuery", () => {
    expect(mapsDeeplink(item({ lat: 35.01, lng: 135.76 }))).toBe(
      "https://www.google.com/maps/search/?api=1&query=35.01%2C135.76",
    );
  });
  it("returns null when neither mapsQuery nor full coords exist", () => {
    expect(mapsDeeplink(item())).toBeNull();
    expect(mapsDeeplink(item({ lat: 35.01, lng: null }))).toBeNull();
  });
});

describe("mapsDayDeeplink", () => {
  it("builds one search URL from destination + every item's mapsQuery", () => {
    const d = day({
      items: [
        item({ mapsQuery: "Kyoto Tower" }),
        item({ mapsQuery: "Fushimi Inari" }),
      ],
    });
    expect(mapsDayDeeplink(d, "Kyoto")).toBe(
      `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(
        "Kyoto, Kyoto Tower, Fushimi Inari",
      )}`,
    );
  });

  it("falls back to title when an item has no mapsQuery", () => {
    const d = day({
      items: [
        item({ mapsQuery: "Kyoto Tower" }),
        item({ title: "Nishiki Market", mapsQuery: null }),
      ],
    });
    expect(mapsDayDeeplink(d, "Kyoto")).toBe(
      `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(
        "Kyoto, Kyoto Tower, Nishiki Market",
      )}`,
    );
  });

  it("skips items lacking both mapsQuery and a non-empty title", () => {
    const d = day({
      items: [
        item({ mapsQuery: "Kyoto Tower" }),
        item({ title: "", mapsQuery: null }),
        item({ mapsQuery: "Gion" }),
      ],
    });
    expect(mapsDayDeeplink(d, "Kyoto")).toBe(
      `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(
        "Kyoto, Kyoto Tower, Gion",
      )}`,
    );
  });

  it("returns null when the day has no usable place names", () => {
    expect(mapsDayDeeplink(day(), "Kyoto")).toBeNull();
    expect(
      mapsDayDeeplink(
        day({ items: [item({ title: "", mapsQuery: null })] }),
        "Kyoto",
      ),
    ).toBeNull();
  });

  it("front-loads destination and URL-encodes the whole query (spaces/中文)", () => {
    const d = day({ items: [item({ mapsQuery: "清水寺" })] });
    const url = mapsDayDeeplink(d, "京都 行程")!;
    expect(url).toBe(
      `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(
        "京都 行程, 清水寺",
      )}`,
    );
    // encoded substring present; no raw space in the query
    expect(url).toContain(encodeURIComponent("京都 行程, 清水寺"));
    expect(url).not.toContain("query=京都 行程");
  });
});
