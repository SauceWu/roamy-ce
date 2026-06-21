import { describe, it, expect } from 'vitest';
import { SessionClaims, isExpired, type SessionClaimsT } from './claims.js';

const valid: SessionClaimsT = {
  sub: 'user-123',
  iss: 'roamy-api',
  iat: 1000,
  exp: 2000,
  ver: 1,
};

describe('SessionClaims', () => {
  it('accepts a fully-populated valid claims object', () => {
    expect(SessionClaims.parse(valid)).toEqual(valid);
  });

  it('throws when a required field is missing', () => {
    const { exp: _exp, ...missing } = valid;
    expect(() => SessionClaims.parse(missing)).toThrow();
  });

  it('throws when a field has the wrong type', () => {
    expect(() => SessionClaims.parse({ ...valid, iat: 'nope' })).toThrow();
  });

  it('throws when iat/exp are non-integers', () => {
    expect(() => SessionClaims.parse({ ...valid, exp: 1.5 })).toThrow();
  });
});

describe('isExpired', () => {
  it('returns true when now >= exp', () => {
    expect(isExpired(valid, 2000)).toBe(true);
    expect(isExpired(valid, 2001)).toBe(true);
  });

  it('returns false when now < exp', () => {
    expect(isExpired(valid, 1999)).toBe(false);
  });

  it('is pure / idempotent for the same input', () => {
    expect(isExpired(valid, 1500)).toBe(isExpired(valid, 1500));
  });
});
