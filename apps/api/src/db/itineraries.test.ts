// RED→GREEN for db/itineraries.ts — ItineraryRepository over node:sqlite.
//
// Locks the security-critical pure logic that HTTP routes (Plan 02) ride on:
//   - per-user isolation by (id AND user_id) double predicate (IDOR floor)
//   - Itinerary.parse on write (reject illegal blob) AND read (never trust DB)
//   - idempotent delete (changes>0), newest-first listing
import { describe, expect, it, beforeEach } from "vitest";
import type { DatabaseSync } from "node:sqlite";
import type { ItineraryT } from "@roamy/core";
import { openDb } from "./client.js";
import { createItineraryRepo, type ItineraryRepository } from "./itineraries.js";

// A minimal but schema-valid Itinerary fixture.
function makeItinerary(destination = "Kyoto"): ItineraryT {
  return {
    destination,
    title: `${destination} trip`,
    summary: null,
    days: [
      {
        day: 1,
        area: "Higashiyama",
        summary: null,
        items: [
          {
            time: "09:00",
            title: "Kiyomizu-dera",
            type: "sight",
            durationMin: 90,
            priceLevel: "$",
            description: null,
            lat: 34.9948,
            lng: 135.785,
            mapsQuery: "Kiyomizu-dera",
          },
        ],
      },
    ],
  };
}

describe("ItineraryRepository", () => {
  let db: DatabaseSync;
  let repo: ItineraryRepository;

  beforeEach(() => {
    db = openDb(":memory:");
    repo = createItineraryRepo(db);
  });

  it("save returns {id,userId,createdAt,itinerary} and persists JSON", () => {
    const saved = repo.save("user-a", makeItinerary());
    expect(saved.id).toBeTruthy();
    expect(saved.userId).toBe("user-a");
    expect(typeof saved.createdAt).toBe("number");
    expect(saved.itinerary.destination).toBe("Kyoto");

    const row = db
      .prepare("SELECT data FROM itineraries WHERE id = ?")
      .get(saved.id) as { data: string } | undefined;
    expect(row).toBeDefined();
    expect(JSON.parse(row!.data).destination).toBe("Kyoto");
  });

  it("save rejects an illegal itinerary blob (Itinerary.parse on write)", () => {
    expect(() => repo.save("user-a", { not: "an itinerary" })).toThrow();
    // Nothing should have been written.
    const all = db.prepare("SELECT COUNT(*) AS c FROM itineraries").get() as {
      c: number;
    };
    expect(all.c).toBe(0);
  });

  it("getById returns the parsed itinerary for the owner", () => {
    const saved = repo.save("user-a", makeItinerary("Osaka"));
    const got = repo.getById("user-a", saved.id);
    expect(got).not.toBeNull();
    expect(got!.id).toBe(saved.id);
    expect(got!.userId).toBe("user-a");
    expect(got!.itinerary.destination).toBe("Osaka");
  });

  it("getById returns null for a non-existent id", () => {
    expect(repo.getById("user-a", "does-not-exist")).toBeNull();
  });

  // --- cross-user isolation (IDOR floor) -----------------------------------
  it("getById from another user returns null (no existence leak)", () => {
    const saved = repo.save("user-a", makeItinerary());
    expect(repo.getById("user-b", saved.id)).toBeNull();
    // owner still sees it
    expect(repo.getById("user-a", saved.id)).not.toBeNull();
  });

  it("deleteById from another user returns false and leaves the record", () => {
    const saved = repo.save("user-a", makeItinerary());
    expect(repo.deleteById("user-b", saved.id)).toBe(false);
    // record survives for the owner
    expect(repo.getById("user-a", saved.id)).not.toBeNull();
  });

  // --- delete semantics ----------------------------------------------------
  it("deleteById by owner returns true and the record disappears", () => {
    const saved = repo.save("user-a", makeItinerary());
    expect(repo.deleteById("user-a", saved.id)).toBe(true);
    expect(repo.getById("user-a", saved.id)).toBeNull();
  });

  it("deleteById is idempotent — second delete returns false", () => {
    const saved = repo.save("user-a", makeItinerary());
    expect(repo.deleteById("user-a", saved.id)).toBe(true);
    expect(repo.deleteById("user-a", saved.id)).toBe(false);
  });

  // --- listByUser ----------------------------------------------------------
  it("listByUser returns only the user's records, newest-first", () => {
    const first = repo.save("user-a", makeItinerary("First"));
    // Force a later createdAt by mutating via the public surface is not possible;
    // instead rewrite the first row's created_at to be older so ordering is
    // deterministic regardless of clock granularity.
    db.prepare("UPDATE itineraries SET created_at = ? WHERE id = ?").run(
      1000,
      first.id,
    );
    const second = repo.save("user-a", makeItinerary("Second"));
    db.prepare("UPDATE itineraries SET created_at = ? WHERE id = ?").run(
      2000,
      second.id,
    );
    // A different user's record must not appear.
    repo.save("user-b", makeItinerary("Other"));

    const list = repo.listByUser("user-a");
    expect(list).toHaveLength(2);
    expect(list[0]!.itinerary.destination).toBe("Second"); // newest first
    expect(list[1]!.itinerary.destination).toBe("First");
  });

  it("listByUser returns [] for a user with no records", () => {
    expect(repo.listByUser("nobody")).toEqual([]);
  });

  // --- tampered DB blob (Tampering, T-08-02) --------------------------------
  it("getById throws if the stored blob is illegal JSON-but-not-Itinerary", () => {
    const saved = repo.save("user-a", makeItinerary());
    // Someone hand-edits the DB to an illegal (yet valid-JSON) blob.
    db.prepare("UPDATE itineraries SET data = ? WHERE id = ?").run(
      '{"evil":true}',
      saved.id,
    );
    expect(() => repo.getById("user-a", saved.id)).toThrow();
  });

  // --- listByUser graceful degradation on a corrupt blob (BL-01) -----------
  it("listByUser skips a corrupt row and still returns the user's valid ones", () => {
    const good1 = repo.save("user-a", makeItinerary("Good1"));
    db.prepare("UPDATE itineraries SET created_at = ? WHERE id = ?").run(
      1000,
      good1.id,
    );
    const bad = repo.save("user-a", makeItinerary("Bad"));
    db.prepare("UPDATE itineraries SET created_at = ? WHERE id = ?").run(
      2000,
      bad.id,
    );
    const good2 = repo.save("user-a", makeItinerary("Good2"));
    db.prepare("UPDATE itineraries SET created_at = ? WHERE id = ?").run(
      3000,
      good2.id,
    );
    // Corrupt the middle row's blob (valid JSON, illegal Itinerary).
    db.prepare("UPDATE itineraries SET data = ? WHERE id = ?").run(
      '{"evil":true}',
      bad.id,
    );

    // Must NOT throw — the corrupt row is skipped, the valid ones survive.
    const list = repo.listByUser("user-a");
    expect(list).toHaveLength(2);
    expect(list.map((s) => s.itinerary.destination)).toEqual([
      "Good2",
      "Good1",
    ]);
    expect(list.find((s) => s.id === bad.id)).toBeUndefined();
  });
});
