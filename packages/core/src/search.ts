// @roamy/core — searchPlaces (pure deterministic mock + injectable seam).
//
// `searchPlaces(query, opts?)` returns a `Place[]` for a destination/query.
// Today it serves a deterministic, in-module mock dataset; tomorrow a real
// place source (e.g. Google Places) is injected via `opts.deps.source` from a
// SHELL — the network call NEVER enters core (CORE-05 / CORE-07, ARCHITECTURE
// anti-pattern 1). This keeps core pure: zod only, no fs/http/fetch/Node APIs.
//
// Determinism: results are a pure function of (query, interests, limit). No
// Math.random, no Date.now — every call with the same args is deeply equal,
// which is what buildItinerary and every shell rely on.
import { Place, type PlaceT } from "./schemas.js";

/** Options accepted by {@link searchPlaces}. */
export interface SearchOpts {
  /** Interests used to bias ordering/filtering of mock results. */
  interests?: string[];
  /** Maximum number of places to return. */
  limit?: number;
  /** Injection seam for a future external/network place source. */
  deps?: SearchDeps;
}

/**
 * Dependency seam. A shell can inject `source` to replace the built-in mock
 * with a real (possibly async) place provider. Core never imports such a
 * provider itself — it only accepts one here.
 */
export interface SearchDeps {
  source?: (query: string, opts?: SearchOpts) => PlaceT[] | Promise<PlaceT[]>;
}

/**
 * A small deterministic palette of place "archetypes". Each query produces a
 * stable, query-namespaced slice of these so buildItinerary has real variety
 * (multiple `type`s, a mix of concrete and null `durationMin`/`priceLevel`).
 */
interface Archetype {
  slug: string;
  name: string;
  type: PlaceT["type"];
  durationMin: number | null;
  priceLevel: PlaceT["priceLevel"];
  interests: string[];
}

const ARCHETYPES: readonly Archetype[] = [
  { slug: "old-town", name: "Historic Old Town", type: "sight", durationMin: 120, priceLevel: null, interests: ["history", "culture", "architecture"] },
  { slug: "central-market", name: "Central Market", type: "food", durationMin: 90, priceLevel: "$", interests: ["food", "shopping", "local"] },
  { slug: "grand-museum", name: "Grand Museum", type: "sight", durationMin: 150, priceLevel: "$$", interests: ["art", "history", "culture"] },
  { slug: "riverside-walk", name: "Riverside Walk", type: "activity", durationMin: 60, priceLevel: null, interests: ["nature", "relax", "outdoors"] },
  { slug: "rooftop-bar", name: "Rooftop Bar", type: "food", durationMin: null, priceLevel: "$$$", interests: ["nightlife", "views", "drinks"] },
  { slug: "city-park", name: "City Park", type: "activity", durationMin: 75, priceLevel: null, interests: ["nature", "relax", "family"] },
  { slug: "harbor-cruise", name: "Harbor Cruise", type: "activity", durationMin: 90, priceLevel: "$$$", interests: ["views", "outdoors", "sightseeing"] },
  { slug: "artisan-quarter", name: "Artisan Quarter", type: "sight", durationMin: null, priceLevel: "$$", interests: ["art", "shopping", "culture"] },
  { slug: "street-food-lane", name: "Street Food Lane", type: "food", durationMin: 60, priceLevel: "$", interests: ["food", "local", "budget"] },
  { slug: "observation-deck", name: "Observation Deck", type: "sight", durationMin: 45, priceLevel: "$$", interests: ["views", "architecture", "sightseeing"] },
  { slug: "botanical-garden", name: "Botanical Garden", type: "activity", durationMin: 120, priceLevel: "$", interests: ["nature", "relax", "family"] },
  { slug: "night-market", name: "Night Market", type: "food", durationMin: null, priceLevel: "$$", interests: ["nightlife", "food", "shopping"] },
];

/**
 * Deterministic, stable string hash (FNV-1a, 32-bit). Pure arithmetic — no
 * randomness — so the same string always yields the same number. Used only to
 * derive stable, query-dependent coordinates for the mock dataset.
 */
function hash32(input: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < input.length; i++) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  // force unsigned 32-bit
  return h >>> 0;
}

/** Normalize a query into a stable, namespacing slug. */
function querySlug(query: string): string {
  return query.trim().toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "") || "destination";
}

/**
 * Build the built-in mock dataset for a query. Returns every archetype mapped
 * into a query-namespaced, schema-valid `Place`. Ordering and field values are
 * a pure function of the query, so results are fully deterministic.
 */
function mockSource(query: string): PlaceT[] {
  const slug = querySlug(query);
  const label = query.trim() || "Destination";
  return ARCHETYPES.map((arc, i) => {
    const seed = hash32(`${slug}:${arc.slug}`);
    // Deterministic, query-dependent coordinates (stable, bounded).
    const lat = Number((((seed % 18000) / 100) - 90).toFixed(4));
    const lng = Number(((((seed >>> 8) % 36000) / 100) - 180).toFixed(4));
    const place: PlaceT = {
      id: `${slug}-${arc.slug}`,
      name: `${arc.name}, ${label}`,
      type: arc.type,
      address: `${i + 1} ${arc.name} St, ${label}`,
      lat,
      lng,
      priceLevel: arc.priceLevel,
      durationMin: arc.durationMin,
    };
    return place;
  });
}

/**
 * Score an archetype against the caller's interests. Higher = more relevant.
 * Pure: deterministic for the same inputs. Used to bias ordering so results
 * are query/interest-relevant while staying stable.
 */
function interestScore(arc: Archetype, interests: string[]): number {
  if (interests.length === 0) return 0;
  const wanted = new Set(interests.map((s) => s.trim().toLowerCase()));
  let score = 0;
  for (const tag of arc.interests) if (wanted.has(tag)) score++;
  return score;
}

/**
 * Return a deterministic, schema-valid `Place[]` for a destination query.
 *
 * - When `opts.deps.source` is provided, delegates to it (the seam for a
 *   future external/network provider injected from a shell).
 * - Otherwise serves the built-in deterministic mock, biased by
 *   `opts.interests` and truncated to `opts.limit`.
 *
 * Always pure: no randomness, no Node/network APIs.
 */
export function searchPlaces(query: string, opts?: SearchOpts): PlaceT[] {
  // The injection seam: a shell-provided source replaces the mock entirely.
  if (opts?.deps?.source) {
    const out = opts.deps.source(query, opts);
    // Core stays synchronous; if a shell injects an async source it is the
    // shell's responsibility to await before handing data to core. We return
    // the value as-is (callers using a sync source get the array directly).
    return out as PlaceT[];
  }

  const interests = opts?.interests ?? [];

  // Pair each archetype with its built-in mock Place, then order by interest
  // relevance (stable: ties keep original archetype order).
  const places = mockSource(query);
  const ordered = ARCHETYPES.map((arc, i) => ({
    place: places[i]!,
    score: interestScore(arc, interests),
    index: i,
  }))
    .sort((a, b) => (b.score - a.score) || (a.index - b.index))
    .map((entry) => entry.place);

  const limited =
    typeof opts?.limit === "number" && opts.limit >= 0
      ? ordered.slice(0, opts.limit)
      : ordered;

  // Validate the mock output so searchPlaces can never emit an invalid Place.
  return limited.map((p) => Place.parse(p));
}
