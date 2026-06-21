import { describe, it, expect } from "vitest";
import { hashPassword, verifyPassword } from "./password.js";

describe("password (argon2id)", () => {
  it("hashPassword returns an argon2id encoded hash", async () => {
    const hash = await hashPassword("correct horse battery staple");
    expect(hash.startsWith("$argon2id$")).toBe(true);
  });

  it("hashing the same plaintext twice yields different hashes (random salt)", async () => {
    const a = await hashPassword("same-password-123");
    const b = await hashPassword("same-password-123");
    expect(a).not.toBe(b);
  });

  it("the hash never contains the plaintext password", async () => {
    const plain = "uniqueplaintextsecret987";
    const hash = await hashPassword(plain);
    expect(hash.includes(plain)).toBe(false);
  });

  it("verifyPassword returns true for the correct plaintext", async () => {
    const plain = "right-password-456";
    const hash = await hashPassword(plain);
    expect(await verifyPassword(hash, plain)).toBe(true);
  });

  it("verifyPassword returns false for a wrong plaintext", async () => {
    const hash = await hashPassword("right-password-456");
    expect(await verifyPassword(hash, "wrong-password-000")).toBe(false);
  });
});
