// @roamy/auth — pure shared auth layer (zod-only).
// Token shape + structural validation + error semantics + request contracts.
// NO crypto / DB / network / secrets — signing & hashing live server-side (apps/api).

export { SessionClaims, isExpired, type SessionClaimsT } from './claims.js';
export { AuthError, type AuthErrorKind } from './errors.js';
export {
  CredentialsInput,
  type CredentialsInputT,
  TelegramLoginInput,
  type TelegramLoginInputT,
} from './requests.js';
export { parseBearer, formatBearer } from './bearer.js';
