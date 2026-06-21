import { describe, it, expect, beforeEach } from "vitest";
import { createAccountStore, type AccountStore } from "./store.js";

let store: AccountStore;

beforeEach(() => {
  store = createAccountStore();
});

describe("account store (in-memory seam)", () => {
  it("createUser by email yields a record with an id, retrievable by email", () => {
    const user = store.createUser({ email: "a@example.com", passwordHash: "h" });
    expect(user.id).toBeTruthy();
    expect(user.email).toBe("a@example.com");
    expect(store.findByEmail("a@example.com")).toEqual(user);
  });

  it("createUser by phone is retrievable by phone", () => {
    const user = store.createUser({ phone: "+15550001111", passwordHash: "h" });
    expect(store.findByPhone("+15550001111")).toEqual(user);
  });

  it("createUser by telegramId is retrievable by telegramId", () => {
    const user = store.createUser({ telegramId: "tg-42" });
    expect(store.findByTelegramId("tg-42")).toEqual(user);
  });

  it("defaults unset identity fields to null", () => {
    const user = store.createUser({ email: "only@example.com" });
    expect(user.phone).toBeNull();
    expect(user.telegramId).toBeNull();
    expect(user.passwordHash).toBeNull();
    expect(user.createdAt).toBeTypeOf("number");
  });

  it("rejects a duplicate email (unique constraint) -> throws", () => {
    store.createUser({ email: "dup@example.com" });
    expect(() => store.createUser({ email: "dup@example.com" })).toThrow();
  });

  it("rejects a duplicate phone and duplicate telegramId -> throws", () => {
    store.createUser({ phone: "+1999" });
    expect(() => store.createUser({ phone: "+1999" })).toThrow();
    store.createUser({ telegramId: "tg-dup" });
    expect(() => store.createUser({ telegramId: "tg-dup" })).toThrow();
  });

  it("returns null for misses (does not throw)", () => {
    expect(store.findByEmail("nobody@example.com")).toBeNull();
    expect(store.findByPhone("+10000")).toBeNull();
    expect(store.findByTelegramId("tg-none")).toBeNull();
  });
});
