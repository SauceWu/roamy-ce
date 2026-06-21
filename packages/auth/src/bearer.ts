/** Pure string logic for the Bearer auth scheme. No keys, no crypto. */

/**
 * Extract the token from an `Authorization: Bearer <token>` header.
 * Returns null for a missing header, a non-Bearer scheme, or an empty token.
 */
export function parseBearer(header: string | undefined | null): string | null {
  if (!header) return null;
  const [scheme, ...rest] = header.split(' ');
  if (scheme !== 'Bearer') return null;
  const token = rest.join(' ').trim();
  return token.length > 0 ? token : null;
}

/** Build an `Authorization` header value for a token. */
export function formatBearer(token: string): string {
  return `Bearer ${token}`;
}
