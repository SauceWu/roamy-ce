// Password hashing — server-only argon2id (AUTH-02, T-06-07).
//
// argon2id is OWASP's first-choice password KDF. Hashing happens ONLY here,
// server-side. The plaintext password is NEVER persisted, NEVER returned, and
// NEVER logged — only the encoded argon2id hash (which embeds its own random
// salt + parameters) is suitable for storage.
//
// Build-time contingency: if argon2@0.44.0 (node-gyp native build) cannot
// compile in a given environment, swap to the API-equivalent @node-rs/argon2
// (pure-Rust, prebuilt binaries) — `hash` / `verify` have the same shape.
import argon2 from "argon2";

/**
 * Hash a plaintext password with argon2id. Returns the encoded "$argon2id$..."
 * string.
 *
 * Params are pinned EXPLICITLY (not left to library defaults) so a dependency
 * upgrade cannot silently change our hashing cost, and so the policy is
 * self-documenting. These match argon2@0.44's defaults and satisfy OWASP's
 * argon2id recommendation (minimums: m=19456, t=2, p=1).
 */
export async function hashPassword(plain: string): Promise<string> {
  return argon2.hash(plain, {
    type: argon2.argon2id,
    memoryCost: 65536, // 64 MiB — OWASP recommended minimum 19456
    timeCost: 3, // iterations — OWASP recommended minimum 2
    parallelism: 4, // OWASP recommended minimum 1
  });
}

/** Verify a plaintext against a stored argon2id hash. Returns true on match. */
export async function verifyPassword(
  hash: string,
  plain: string,
): Promise<boolean> {
  return argon2.verify(hash, plain);
}
