import { describe, it, expect } from "vitest";
import {
  Place,
  ItineraryInput,
  Itinerary,
  type PlaceT,
  type ItineraryInputT,
  type ItineraryT,
} from "../src/schemas.js";

describe("Place schema", () => {
  it("parses a minimal valid place (nullable extras may be null)", () => {
    const value: PlaceT = {
      id: "p1",
      name: "Eiffel Tower",
      type: "sight",
      address: null,
      lat: null,
      lng: null,
      priceLevel: null,
      durationMin: null,
    };
    expect(Place.parse(value)).toEqual(value);
  });

  it("parses a fully-populated valid place", () => {
    const value: PlaceT = {
      id: "p2",
      name: "Le Comptoir",
      type: "food",
      address: "9 Carrefour de l'Odeon",
      lat: 48.85,
      lng: 2.34,
      priceLevel: "$$$",
      durationMin: 90,
    };
    expect(Place.parse(value)).toEqual(value);
  });

  it("throws on an invalid closed `type` enum value", () => {
    expect(() =>
      Place.parse({
        id: "p3",
        name: "Mystery",
        type: "museum", // not in the closed enum
        address: null,
        lat: null,
        lng: null,
        priceLevel: null,
        durationMin: null,
      }),
    ).toThrow();
  });

  it("throws when a required field is missing", () => {
    expect(() =>
      Place.parse({
        name: "No id here",
        type: "sight",
        address: null,
        lat: null,
        lng: null,
        priceLevel: null,
        durationMin: null,
      }),
    ).toThrow();
  });

  it("throws on an invalid priceLevel enum value", () => {
    expect(() =>
      Place.parse({
        id: "p4",
        name: "Bad price",
        type: "food",
        address: null,
        lat: null,
        lng: null,
        priceLevel: "cheap", // not one of $ / $$ / $$$ / $$$$
        durationMin: null,
      }),
    ).toThrow();
  });
});

describe("ItineraryInput schema", () => {
  it("parses a valid input (pace passed explicitly, no default)", () => {
    const value: ItineraryInputT = {
      destination: "Paris",
      days: 3,
      interests: ["food", "history"],
      pace: "balanced",
    };
    expect(ItineraryInput.parse(value)).toEqual(value);
  });

  it("throws on a non-positive `days`", () => {
    expect(() =>
      ItineraryInput.parse({
        destination: "Paris",
        days: 0,
        interests: [],
        pace: "relaxed",
      }),
    ).toThrow();
  });

  it("throws on an invalid `pace` enum value", () => {
    expect(() =>
      ItineraryInput.parse({
        destination: "Paris",
        days: 2,
        interests: [],
        pace: "leisurely", // not in the closed enum
      }),
    ).toThrow();
  });
});

describe("Itinerary schema", () => {
  it("parses a valid itinerary with tightened item + day fields", () => {
    const value: ItineraryT = {
      destination: "Paris",
      title: null,
      summary: null,
      days: [
        {
          day: 1,
          area: "Left Bank",
          summary: "Museums and a riverside dinner.",
          items: [
            {
              time: "09:00",
              title: "Musee d'Orsay",
              type: "sight",
              durationMin: 120,
              priceLevel: null,
              description: "Impressionist collection.",
              lat: 48.86,
              lng: 2.326,
              mapsQuery: "Musee d'Orsay, Paris",
            },
            {
              time: "13:00",
              title: "Lunch",
              type: "food",
              durationMin: 60,
              priceLevel: "$$",
              description: null,
              lat: null,
              lng: null,
              mapsQuery: null,
            },
          ],
        },
      ],
    };
    expect(Itinerary.parse(value)).toEqual(value);
  });

  it("throws on an invalid item `type` enum value", () => {
    expect(() =>
      Itinerary.parse({
        destination: "Paris",
        title: null,
        summary: null,
        days: [
          {
            day: 1,
            area: null,
            summary: null,
            items: [
              {
                time: "09:00",
                title: "Bad type",
                type: "museum", // invalid
                durationMin: null,
                priceLevel: null,
                description: null,
                mapsQuery: null,
              },
            ],
          },
        ],
      }),
    ).toThrow();
  });

  it("throws when a day is missing its required `items`", () => {
    expect(() =>
      Itinerary.parse({
        destination: "Paris",
        title: null,
        summary: null,
        days: [{ day: 1, area: null, summary: null }],
      }),
    ).toThrow();
  });
});
