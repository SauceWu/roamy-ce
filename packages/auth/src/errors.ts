/** Shared auth error semantics, used by all three shells. Pure — no HTTP/res coupling. */
export type AuthErrorKind = 'expired' | 'malformed' | 'unauthenticated';

export class AuthError extends Error {
  readonly kind: AuthErrorKind;

  constructor(kind: AuthErrorKind, message?: string) {
    super(message ?? kind);
    this.name = 'AuthError';
    this.kind = kind;
  }
}
