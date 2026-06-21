// TokenStore — the platform-agnostic interface for persisting the user's session token.
//
// The concrete IMPLEMENTATION is split by platform and resolved by Metro at import of
// `./tokenStore`:
//   - tokenStore.native.ts  → expo-secure-store (OS keystore; AUTH-04). NEVER plaintext AsyncStorage.
//   - tokenStore.web.ts     → localStorage (the user's own session token; XSS note in that file).
//
// Metro picks the matching platform file when a consumer imports `./tokenStore` (no explicit
// .native/.web suffix). This bare file is the type contract + a no-persistence fallback used
// only where neither platform file resolves (e.g. the jest/node test env, where AuthProvider
// is always given a mock store anyway). Tests inject their own mock store, so this fallback is
// never the persistence path under test.
export interface TokenStore {
  /** Read the persisted token (null when absent). */
  get(): Promise<string | null>;
  /** Persist the token. */
  set(token: string): Promise<void>;
  /** Remove the persisted token (logout). */
  clear(): Promise<void>;
}

// In-memory fallback: only reached when neither platform file resolves. NOT used in production
// (native → secure-store, web → localStorage) and NOT used in tests (mock injected).
let memory: string | null = null;
export const tokenStore: TokenStore = {
  get: async () => memory,
  set: async (token: string) => {
    memory = token;
  },
  clear: async () => {
    memory = null;
  },
};
