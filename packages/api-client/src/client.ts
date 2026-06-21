// The single shared network call to `@roamy/api`.
//
// Both the unified RNW app (Phase 4) and Telegram (Phase 5) consume THIS — no
// client ever reimplements the `/api/plan` request. Core is imported for TYPES
// ONLY (`import type`), so the TS compiler erases it and no core runtime (zod)
// is ever bundled into a client. Behavior reaches the api over HTTP.
//
// `fetch` is global on every target (Node 22+, React Native, browsers) — no
// axios / network dependency is added here.
import type { ItineraryInputT, ItineraryT } from "@roamy/core";
import type { CredentialsInputT, TelegramLoginInputT } from "@roamy/auth";
import type { ApiClientConfig } from "./config.js";
import { ApiError } from "./errors.js";

/**
 * Wire shape of a saved itinerary returned by `@roamy/api`.
 *
 * `itinerary` is the core `Itinerary` type — imported as a TYPE only so the zod
 * runtime is never bundled into a client. The api re-validates with
 * `Itinerary.parse` on write AND read, so this body is cast, not re-validated
 * (re-validating here would pull core's zod runtime in, breaking type-only).
 */
export interface SavedItinerary {
  id: string;
  createdAt: string | number;
  itinerary: ItineraryT;
}

/** Base request headers; merges the client-level token provider when present. */
function buildHeaders(cfg: ApiClientConfig): Record<string, string> {
  const headers: Record<string, string> = {
    "content-type": "application/json",
  };
  // Client-level token provider (set once on the config). When it returns
  // undefined (not logged in) we add nothing — the protected call still fires
  // and the server's 401 surfaces as ApiError("unauthorized") below.
  Object.assign(headers, cfg.getAuthHeader?.() ?? {});
  return headers;
}

/**
 * Single fetch choke point: performs the request, maps a `fetch` rejection to
 * `ApiError("network")`, and 401 to `ApiError("unauthorized")` (never silently
 * swallowed — shells route to login). Returns the raw `Response` for the caller
 * to map remaining status codes per its own contract.
 */
async function doFetch(
  url: string,
  init: RequestInit,
): Promise<Response> {
  let res: Response;
  try {
    res = await fetch(url, init);
  } catch (cause) {
    // network failure / abort — never leaks a secret here.
    throw new ApiError("network", cause);
  }
  if (res.status === 401) {
    const body = await res.json().catch(() => ({}));
    throw new ApiError("unauthorized", body);
  }
  return res;
}

/**
 * POST an `ItineraryInput` to `{baseUrl}/api/plan` and return the parsed
 * `Itinerary`.
 *
 * The api guarantees a schema-valid `Itinerary` on 200 (it retries + falls back
 * to the deterministic core builder server-side), so the body is cast rather
 * than re-validated — re-validating would require bundling core's zod runtime,
 * which violates the type-only constraint.
 *
 * Throws `ApiError`:
 *   - `"invalid_input"` on HTTP 400 (carries the `{ error, issues }` body)
 *   - `"server_error"` on any other non-2xx (carries `{ status }`)
 *   - `"network"` if `fetch` itself rejects (offline / DNS / abort)
 */
export async function planItinerary(
  input: ItineraryInputT,
  cfg: ApiClientConfig,
): Promise<ItineraryT> {
  const res = await doFetch(`${cfg.baseUrl}/api/plan`, {
    method: "POST",
    headers: buildHeaders(cfg),
    body: JSON.stringify(input),
    signal: cfg.signal,
  });

  if (res.status === 400) {
    const body = await res.json().catch(() => ({}));
    throw new ApiError("invalid_input", body);
  }
  if (!res.ok) {
    throw new ApiError("server_error", { status: res.status });
  }

  return (await res.json()) as ItineraryT; // api guarantees schema-valid
}

/**
 * POST credentials to `{baseUrl}/api/auth/register`, return the issued session token.
 *
 * Throws `ApiError`: 400 → `"invalid_input"` (body); 409 (already registered) →
 * `"server_error"` (`{ status }`, judgement preserved); other non-2xx →
 * `"server_error"`; fetch reject → `"network"`.
 */
export async function register(
  input: CredentialsInputT,
  cfg: ApiClientConfig,
): Promise<{ token: string }> {
  const res = await doFetch(`${cfg.baseUrl}/api/auth/register`, {
    method: "POST",
    headers: buildHeaders(cfg),
    body: JSON.stringify(input),
    signal: cfg.signal,
  });
  if (res.status === 400) {
    const body = await res.json().catch(() => ({}));
    throw new ApiError("invalid_input", body);
  }
  if (!res.ok) {
    throw new ApiError("server_error", { status: res.status });
  }
  return (await res.json()) as { token: string };
}

/**
 * POST credentials to `{baseUrl}/api/auth/login`, return the issued session token.
 *
 * Throws `ApiError`: 400 → `"invalid_input"`; 401 (bad credentials) →
 * `"unauthorized"` (handled in `doFetch`); other non-2xx → `"server_error"`;
 * fetch reject → `"network"`.
 */
export async function login(
  input: CredentialsInputT,
  cfg: ApiClientConfig,
): Promise<{ token: string }> {
  const res = await doFetch(`${cfg.baseUrl}/api/auth/login`, {
    method: "POST",
    headers: buildHeaders(cfg),
    body: JSON.stringify(input),
    signal: cfg.signal,
  });
  if (res.status === 400) {
    const body = await res.json().catch(() => ({}));
    throw new ApiError("invalid_input", body);
  }
  if (!res.ok) {
    throw new ApiError("server_error", { status: res.status });
  }
  return (await res.json()) as { token: string };
}

/**
 * POST `{ initData }` to `{baseUrl}/api/auth/telegram`, return the issued token.
 *
 * Throws `ApiError`: 400 → `"invalid_input"`; 401 (invalid init data) →
 * `"unauthorized"`; other non-2xx → `"server_error"`; fetch reject → `"network"`.
 */
export async function telegramLogin(
  input: TelegramLoginInputT,
  cfg: ApiClientConfig,
): Promise<{ token: string }> {
  const res = await doFetch(`${cfg.baseUrl}/api/auth/telegram`, {
    method: "POST",
    headers: buildHeaders(cfg),
    body: JSON.stringify(input),
    signal: cfg.signal,
  });
  if (res.status === 400) {
    const body = await res.json().catch(() => ({}));
    throw new ApiError("invalid_input", body);
  }
  if (!res.ok) {
    throw new ApiError("server_error", { status: res.status });
  }
  return (await res.json()) as { token: string };
}

/**
 * POST an `Itinerary` to `{baseUrl}/api/itineraries` (protected). Merges the
 * client-level auth header. Returns the saved record.
 *
 * Throws `ApiError`: 400 → `"invalid_input"`; 401 (no/invalid token) →
 * `"unauthorized"`; other non-2xx → `"server_error"`; fetch reject → `"network"`.
 */
export async function saveItinerary(
  itinerary: ItineraryT,
  cfg: ApiClientConfig,
): Promise<SavedItinerary> {
  const res = await doFetch(`${cfg.baseUrl}/api/itineraries`, {
    method: "POST",
    headers: buildHeaders(cfg),
    body: JSON.stringify(itinerary),
    signal: cfg.signal,
  });
  if (res.status === 400) {
    const body = await res.json().catch(() => ({}));
    throw new ApiError("invalid_input", body);
  }
  if (!res.ok) {
    throw new ApiError("server_error", { status: res.status });
  }
  return (await res.json()) as SavedItinerary; // api guarantees its own contract
}

/**
 * GET `{baseUrl}/api/itineraries` (protected). Merges the client-level auth
 * header. Returns the user's saved itineraries, newest-first (server-guaranteed).
 *
 * Throws `ApiError`: 401 → `"unauthorized"`; other non-2xx → `"server_error"`;
 * fetch reject → `"network"`.
 */
export async function listItineraries(
  cfg: ApiClientConfig,
): Promise<SavedItinerary[]> {
  const res = await doFetch(`${cfg.baseUrl}/api/itineraries`, {
    method: "GET",
    headers: buildHeaders(cfg),
    signal: cfg.signal,
  });
  if (!res.ok) {
    throw new ApiError("server_error", { status: res.status });
  }
  const body = (await res.json()) as { itineraries: SavedItinerary[] };
  return body.itineraries;
}

/**
 * DELETE `{baseUrl}/api/itineraries/:id` (protected). Merges the client-level
 * auth header. Resolves on 204.
 *
 * Throws `ApiError`: 401 → `"unauthorized"`; 404 (already deleted / not yours) →
 * `"server_error"` (`{ status: 404 }` — clients may treat as gone, but `list` is
 * the source of truth); other non-2xx → `"server_error"`; fetch reject →
 * `"network"`.
 */
export async function deleteItinerary(
  id: string,
  cfg: ApiClientConfig,
): Promise<void> {
  const res = await doFetch(`${cfg.baseUrl}/api/itineraries/${id}`, {
    method: "DELETE",
    headers: buildHeaders(cfg),
    signal: cfg.signal,
  });
  if (res.status === 204) {
    return;
  }
  if (!res.ok) {
    throw new ApiError("server_error", { status: res.status });
  }
}
