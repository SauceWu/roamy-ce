import type { ApiClientConfig } from '@roamy/api-client';
import { resolveBaseUrl } from '@roamy/api-client';

// apiConfig — the app's SINGLE @roamy/api-client config singleton.
//
// `getAuthHeader` is the CLIENT-LEVEL token provider (set once, reused by every protected
// call — save / list / delete, and /api/plan when logged in). AuthProvider owns the current
// token via setAuthToken() below; api-client reads it through getAuthHeader on each request.
// When no token is set (anonymous) getAuthHeader returns undefined → protected calls still
// fire and the server's 401 surfaces as ApiError('unauthorized') (never swallowed), while
// /api/plan stays anonymously usable (200).
//
// The token lives ONLY in this module's closure (memory) + the platform tokenStore — it is
// never written into a bundle, a log, or a response. baseUrl is the non-secret
// EXPO_PUBLIC_API_URL (resolved once at first read).

let currentToken: string | null = null;
let baseUrl: string | null = null;

function getBaseUrl(): string {
  baseUrl ??= resolveBaseUrl();
  return baseUrl;
}

/** Set/clear the in-memory token used by the client-level getAuthHeader provider. */
export function setAuthToken(token: string | null): void {
  currentToken = token;
}

/** The single client-level config passed to every api-client call. */
export const apiConfig: ApiClientConfig = {
  get baseUrl() {
    return getBaseUrl();
  },
  getAuthHeader: () =>
    currentToken ? { Authorization: `Bearer ${currentToken}` } : undefined,
};

/**
 * Build a per-call config from the singleton plus a one-off AbortSignal (the singleton's
 * baseUrl + client-level getAuthHeader are preserved; only `signal` is added). Used by
 * useItineraryQuery so an in-flight /api/plan can be cancelled without losing the token.
 */
export function withSignal(signal: AbortSignal): ApiClientConfig {
  return {
    baseUrl: getBaseUrl(),
    signal,
    getAuthHeader: apiConfig.getAuthHeader,
  };
}
