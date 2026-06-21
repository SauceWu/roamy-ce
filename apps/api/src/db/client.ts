// db/client.ts — node:sqlite connection + idempotent schema (Phase 8).
//
// Uses Node's BUILT-IN node:sqlite (DatabaseSync, Node >=24; runtime Node 26),
// so persistence needs ZERO new npm dependency. The Itinerary blob is stored as
// a JSON TEXT column (`data`) — the application layer (db/itineraries.ts) is the
// schema authority via Itinerary.parse on write AND read.
//
// node:sqlite / any Node built-in lives ONLY here under apps/api/src/db — it must
// never leak into @roamy/core (core stays pure / Metro-safe).
//
// Storage-engine note: ROADMAP/research defaulted to Postgres + Drizzle; this
// phase uses node:sqlite because (a) autonomous build/test has no Postgres
// instance, (b) local deploy needs zero DB setup / zero new npm dep, (c) it is
// real persistence (survives restart). The ItineraryRepository interface
// (db/itineraries.ts) wraps storage so Postgres + Drizzle remains a future swap.
import { DatabaseSync } from "node:sqlite";

/**
 * Open (or create) a sqlite database at `path` and ensure the schema exists.
 *
 * @param path `":memory:"` for tests, or a file path (e.g. `"./roamy.db"`) for
 *   real persistence. The env-driven path read lives in Plan 02 (env.ts); this
 *   function takes the path injected so it stays test-friendly.
 *
 * Schema creation is idempotent (every statement uses `IF NOT EXISTS`), so
 * re-opening an existing database is safe.
 */
export function openDb(path: string): DatabaseSync {
  const db = new DatabaseSync(path);

  // WAL for concurrent readers; enforce FK declarations should any be added.
  db.exec("PRAGMA journal_mode = WAL; PRAGMA foreign_keys = ON;");

  db.exec(`
    CREATE TABLE IF NOT EXISTS users (
      id TEXT PRIMARY KEY,
      email TEXT,
      phone TEXT,
      telegram_id TEXT,
      password_hash TEXT,
      created_at INTEGER NOT NULL
    );
    CREATE TABLE IF NOT EXISTS itineraries (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL,
      data TEXT NOT NULL,
      created_at INTEGER NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_itineraries_user
      ON itineraries(user_id, created_at DESC);
  `);

  return db;
}
