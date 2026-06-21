// Account store — in-memory SEAM (AUTH-02, T-06-09).
//
// TODO(Phase 8): this in-memory store is a development/test seam ONLY. Phase 8
// replaces the backing implementation with a durable database-backed store (real
// persistence, durable unique constraints, per-user isolation, session/revocation
// table). The interface below is the contract Phase 8 must satisfy — callers
// depend on `AccountStore`, never on this Map. This phase introduces NO database
// dependency and no remote I/O — just an in-process Map.
import { randomUUID } from "node:crypto";

/** A stored user. Identity fields default to null when unset. */
export interface UserRecord {
  id: string;
  email: string | null;
  phone: string | null;
  telegramId: string | null;
  passwordHash: string | null;
  createdAt: number; // Unix ms
}

/** Fields a caller may supply when creating a user. */
export interface CreateUserInput {
  email?: string;
  phone?: string;
  telegramId?: string;
  passwordHash?: string;
}

export interface AccountStore {
  createUser(input: CreateUserInput): UserRecord;
  findByEmail(email: string): UserRecord | null;
  findByPhone(phone: string): UserRecord | null;
  findByTelegramId(telegramId: string): UserRecord | null;
}

/**
 * Create a fresh in-memory account store. Each call returns an isolated store
 * (its own Maps) — useful for tests and for swapping the impl in Phase 8.
 */
export function createAccountStore(): AccountStore {
  const byId = new Map<string, UserRecord>();
  const emailIndex = new Map<string, string>(); // email -> id
  const phoneIndex = new Map<string, string>(); // phone -> id
  const telegramIndex = new Map<string, string>(); // telegramId -> id

  function createUser(input: CreateUserInput): UserRecord {
    // Unique-constraint checks BEFORE inserting (avoid duplicate accounts).
    if (input.email && emailIndex.has(input.email)) {
      throw new Error("email already registered");
    }
    if (input.phone && phoneIndex.has(input.phone)) {
      throw new Error("phone already registered");
    }
    if (input.telegramId && telegramIndex.has(input.telegramId)) {
      throw new Error("telegramId already registered");
    }

    const record: UserRecord = {
      id: randomUUID(),
      email: input.email ?? null,
      phone: input.phone ?? null,
      telegramId: input.telegramId ?? null,
      passwordHash: input.passwordHash ?? null,
      createdAt: Date.now(),
    };

    byId.set(record.id, record);
    if (record.email) emailIndex.set(record.email, record.id);
    if (record.phone) phoneIndex.set(record.phone, record.id);
    if (record.telegramId) telegramIndex.set(record.telegramId, record.id);
    return record;
  }

  function findBy(
    index: Map<string, string>,
    key: string,
  ): UserRecord | null {
    const id = index.get(key);
    if (id === undefined) return null;
    return byId.get(id) ?? null;
  }

  return {
    createUser,
    findByEmail: (email) => findBy(emailIndex, email),
    findByPhone: (phone) => findBy(phoneIndex, phone),
    findByTelegramId: (telegramId) => findBy(telegramIndex, telegramId),
  };
}
