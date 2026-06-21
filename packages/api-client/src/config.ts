// Configuration for the shared Roamy api-client.
//
// The ONLY config that crosses into a client bundle is a NON-secret base URL.
// No OPENAI_API_KEY, no model name, no openai dependency ever lives here — the
// only secret stays server-side in `@roamy/api` (project security constraint).

/**
 * Client config.
 *
 * - `baseUrl`        — the api origin, e.g. `http://localhost:3000` (non-secret).
 * - `signal`         — optional AbortSignal forwarded to `fetch` for cancellation.
 * - `getAuthHeader`  — CLIENT-LEVEL token provider. Set ONCE on the config a shell
 *                      passes to every call; every protected call (save / list /
 *                      delete) reuses it, so the token is wired in a single place
 *                      and no call re-implements auth header assembly. When it
 *                      returns `undefined` (not logged in) the protected calls
 *                      still fire and the server's 401 surfaces as
 *                      `ApiError("unauthorized")` — never silently swallowed.
 *
 *                      The client stays SHELL-AGNOSTIC: it never decides where the
 *                      token comes from. Each shell owns storage/retrieval (per
 *                      AUTH-04/AUTH-05: the app uses secure-store / localStorage for
 *                      the session token; Telegram exchanges initData for a Bearer)
 *                      and hands back a header map here — no shell-specific code,
 *                      no secret, ever lives in this package.
 */
export interface ApiClientConfig {
  baseUrl: string;
  signal?: AbortSignal;
  getAuthHeader?: () => Record<string, string> | undefined;
}

/**
 * Resolve the api base URL from the non-secret, build-inlined env var.
 * Expo shells (app) read `EXPO_PUBLIC_API_URL`; Node shells with no Expo
 * prefix (Telegram, Phase 5) fall back to `ROAMY_API_URL`. Strips a trailing
 * slash; throws if neither is set so a misconfigured client fails loudly
 * instead of POSTing to `undefined/api/plan`.
 */
export function resolveBaseUrl(): string {
  const url = process.env.EXPO_PUBLIC_API_URL ?? process.env.ROAMY_API_URL;
  if (!url) {
    throw new Error("EXPO_PUBLIC_API_URL or ROAMY_API_URL is not set");
  }
  return url.replace(/\/$/, "");
}
