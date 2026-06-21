// Typed errors for the shared Roamy api-client.
//
// A single discriminated error class so every consumer (app + telegram) can
// branch on a stable `kind` instead of sniffing HTTP status codes or message
// strings. `detail` carries whatever context is useful for that kind (the 400
// validation body, the failing status code, the underlying network error) —
// but NEVER a secret (this package never sees one).

/** What went wrong when talking to `@roamy/api`. */
export type ApiErrorKind =
  | "invalid_input" // HTTP 400 — the api rejected the request body
  | "unauthorized" // HTTP 401 — a protected call ran without a valid token;
  //               the shell should route to login. NEVER swallowed silently —
  //               surfacing it is how the client forces re-authentication.
  | "server_error" // any other non-2xx — the api failed to produce a result
  | "network"; // fetch itself rejected (offline, DNS, CORS, abort)

/**
 * The only error `planItinerary` throws. Discriminate on `.kind`:
 *   try { await planItinerary(...) }
 *   catch (e) { if (e instanceof ApiError && e.kind === "invalid_input") ... }
 */
export class ApiError extends Error {
  readonly kind: ApiErrorKind;
  readonly detail: unknown;

  constructor(kind: ApiErrorKind, detail?: unknown, message?: string) {
    super(message ?? `Roamy api error: ${kind}`);
    this.name = "ApiError";
    this.kind = kind;
    this.detail = detail;
    // Restore the prototype chain for `instanceof` across transpile targets.
    Object.setPrototypeOf(this, ApiError.prototype);
  }
}
