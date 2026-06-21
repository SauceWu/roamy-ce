// db/itineraries.ts — ItineraryRepository interface + node:sqlite impl.
//
// This is the persistence seam for saved itineraries (PLACE-02 backend). The
// interface wraps storage so a future Postgres + Drizzle backend is a drop-in
// swap (see db/client.ts storage-engine note); callers depend on
// ItineraryRepository, never on node:sqlite directly.
//
// Security invariants baked in at the QUERY level (so HTTP routes can't forget):
//   - per-user isolation: getById/deleteById always filter `id = ? AND user_id = ?`
//     so another user's record reads back as null / deletes as false (IDOR floor,
//     T-08-01). HTTP layer (Plan 02) maps null/false -> 404 uniformly (no
//     existence leak, T-08-05).
//   - Itinerary.parse on WRITE (reject illegal input -> route 400, T-08-04) AND
//     on READ (never return an unvalidated DB blob -> tampering throws, T-08-02).
//   - parameterized prepared statements ONLY — never string-concatenated SQL
//     (SQL injection, T-08-03).
import { randomUUID } from "node:crypto";
import type { DatabaseSync } from "node:sqlite";
import { Itinerary, type ItineraryT } from "@roamy/core";

/** A persisted itinerary row, with its blob re-validated via Itinerary.parse. */
export interface SavedItinerary {
  id: string;
  userId: string;
  createdAt: number; // Unix ms
  itinerary: ItineraryT;
}

/**
 * Storage seam for saved itineraries. Every method is scoped to a `userId`;
 * cross-user access is impossible by construction (queries carry the predicate).
 */
export interface ItineraryRepository {
  /** Validate, persist, and return the saved itinerary. Throws on illegal input. */
  save(userId: string, itinerary: unknown): SavedItinerary;
  /** All of the user's itineraries, newest-first. */
  listByUser(userId: string): SavedItinerary[];
  /** The user's itinerary by id, or null (incl. another user's record). */
  getById(userId: string, id: string): SavedItinerary | null;
  /** Delete the user's itinerary by id; returns whether a row was removed. */
  deleteById(userId: string, id: string): boolean;
}

/** The raw shape of an itineraries row as returned by node:sqlite. */
interface ItineraryRow {
  id: string;
  user_id: string;
  data: string;
  created_at: number;
}

/** Re-hydrate a row into a SavedItinerary, re-validating the blob (T-08-02). */
function rowToSaved(row: ItineraryRow): SavedItinerary {
  return {
    id: row.id,
    userId: row.user_id,
    createdAt: row.created_at,
    // Never trust the DB blob — parse on the way out.
    itinerary: Itinerary.parse(JSON.parse(row.data)),
  };
}

export function createItineraryRepo(db: DatabaseSync): ItineraryRepository {
  // Prepared statements are reused; all values pass as positional parameters.
  const insertStmt = db.prepare(
    "INSERT INTO itineraries (id, user_id, data, created_at) VALUES (?, ?, ?, ?)",
  );
  const getStmt = db.prepare(
    "SELECT id, user_id, data, created_at FROM itineraries WHERE id = ? AND user_id = ?",
  );
  const deleteStmt = db.prepare(
    "DELETE FROM itineraries WHERE id = ? AND user_id = ?",
  );
  const listStmt = db.prepare(
    // newest-first; tie-break on the implicit monotonic rowid so two saves within
    // the same millisecond (created_at is ms-resolution Date.now()) still order
    // deterministically by insertion order — without it, same-ms rows come back
    // in an unspecified order (T-08 newest-first regression).
    "SELECT id, user_id, data, created_at FROM itineraries WHERE user_id = ? ORDER BY created_at DESC, rowid DESC",
  );

  return {
    save(userId, itinerary) {
      // Validate BEFORE writing — reject an illegal blob (route maps to 400).
      const parsed = Itinerary.parse(itinerary);
      const id = randomUUID();
      const createdAt = Date.now();
      insertStmt.run(id, userId, JSON.stringify(parsed), createdAt);
      return { id, userId, createdAt, itinerary: parsed };
    },

    getById(userId, id) {
      const row = getStmt.get(id, userId) as unknown as ItineraryRow | undefined;
      if (!row) return null; // not found OR another user's record
      return rowToSaved(row);
    },

    deleteById(userId, id) {
      const res = deleteStmt.run(id, userId);
      return res.changes > 0; // false for another user's / already-deleted row
    },

    listByUser(userId) {
      const rows = listStmt.all(userId) as unknown as ItineraryRow[];
      // Graceful degradation (BL-01): one corrupt/tampered blob must NOT 500 the
      // whole list and hide the user's other valid itineraries. Parse per-row and
      // skip rows that fail Itinerary.parse. NEVER log userId or blob contents —
      // only the non-secret row id, so corruption is diagnosable without leaking.
      const results: SavedItinerary[] = [];
      for (const row of rows) {
        try {
          results.push(rowToSaved(row));
        } catch {
          console.warn("[db] skipping corrupt itinerary row:", row.id);
        }
      }
      return results;
    },
  };
}
