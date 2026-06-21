import { z } from 'zod';

/**
 * Shape of a Roamy session token's payload. The token is issued in apps/api;
 * this package only describes the shape + pure structural checks (server keys stay there).
 */
export const SessionClaims = z.object({
  sub: z.string(), // user id (subject)
  iss: z.string(), // issuer, fixed "roamy-api"
  iat: z.number().int(), // issued-at (Unix seconds)
  exp: z.number().int(), // expiry (Unix seconds)
  ver: z.number().int(), // claims version, for future rotation
});

export type SessionClaimsT = z.infer<typeof SessionClaims>;

/**
 * Pure expiry check. No side effects, idempotent for the same input.
 * Token is expired once the current time reaches its `exp`.
 */
export function isExpired(claims: SessionClaimsT, nowSec: number): boolean {
  return nowSec >= claims.exp;
}
