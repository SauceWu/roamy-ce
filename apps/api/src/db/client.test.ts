// RED→GREEN for db/client.ts — node:sqlite connection + idempotent schema.
//
// Proves openDb(":memory:") returns a ready DatabaseSync (tables created),
// re-opening the same path is idempotent (IF NOT EXISTS), and a file-backed
// db survives a close→reopen (real persistence, not an in-memory Map).
import { existsSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { randomUUID } from "node:crypto";
import { afterEach, describe, expect, it } from "vitest";
import { openDb } from "./client.js";

describe("openDb", () => {
  const tmpFiles: string[] = [];

  afterEach(() => {
    // Clean up any temp db files (+ WAL/SHM sidecars) created by file-mode tests.
    for (const f of tmpFiles) {
      for (const suffix of ["", "-wal", "-shm"]) {
        const p = `${f}${suffix}`;
        if (existsSync(p)) rmSync(p, { force: true });
      }
    }
    tmpFiles.length = 0;
  });

  it("creates the itineraries table so a raw INSERT/SELECT round-trips", () => {
    const db = openDb(":memory:");
    db.prepare(
      "INSERT INTO itineraries (id, user_id, data, created_at) VALUES (?, ?, ?, ?)",
    ).run("it-1", "user-a", "{}", 123);
    const row = db.prepare(
      "SELECT id, user_id, data, created_at FROM itineraries WHERE id = ?",
    ).get("it-1") as
      | { id: string; user_id: string; data: string; created_at: number }
      | undefined;
    expect(row).toBeDefined();
    expect(row?.id).toBe("it-1");
    expect(row?.user_id).toBe("user-a");
    expect(row?.data).toBe("{}");
    expect(row?.created_at).toBe(123);
    db.close();
  });

  it("creates the users table with the expected columns", () => {
    const db = openDb(":memory:");
    db.prepare(
      "INSERT INTO users (id, email, phone, telegram_id, password_hash, created_at) VALUES (?, ?, ?, ?, ?, ?)",
    ).run("u-1", "a@b.com", null, null, "hash", 1);
    const row = db.prepare("SELECT id, email FROM users WHERE id = ?").get("u-1") as
      | { id: string; email: string }
      | undefined;
    expect(row?.email).toBe("a@b.com");
    db.close();
  });

  it("is idempotent — opening the same in-memory shape twice does not throw", () => {
    expect(() => {
      const a = openDb(":memory:");
      a.close();
      const b = openDb(":memory:");
      b.close();
    }).not.toThrow();
  });

  it("re-opening the same FILE path is idempotent and does not throw", () => {
    const path = join(tmpdir(), `roamy-test-${randomUUID()}.db`);
    tmpFiles.push(path);
    const first = openDb(path);
    first.close();
    expect(() => {
      const second = openDb(path);
      second.close();
    }).not.toThrow();
  });

  it("persists rows across close→reopen for a file-backed db", () => {
    const path = join(tmpdir(), `roamy-test-${randomUUID()}.db`);
    tmpFiles.push(path);

    const write = openDb(path);
    write
      .prepare(
        "INSERT INTO itineraries (id, user_id, data, created_at) VALUES (?, ?, ?, ?)",
      )
      .run("persist-1", "user-a", '{"k":1}', 999);
    write.close();

    const read = openDb(path);
    const row = read
      .prepare("SELECT data FROM itineraries WHERE id = ?")
      .get("persist-1") as { data: string } | undefined;
    expect(row?.data).toBe('{"k":1}');
    read.close();
  });
});
