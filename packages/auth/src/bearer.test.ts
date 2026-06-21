import { describe, it, expect } from 'vitest';
import { parseBearer, formatBearer } from './bearer.js';
import { AuthError } from './errors.js';

describe('parseBearer', () => {
  it('extracts the token from a Bearer header', () => {
    expect(parseBearer('Bearer abc')).toBe('abc');
  });

  it('returns null for a non-Bearer scheme', () => {
    expect(parseBearer('tma xxx')).toBeNull();
  });

  it('returns null for undefined / null', () => {
    expect(parseBearer(undefined)).toBeNull();
    expect(parseBearer(null)).toBeNull();
  });

  it('returns null for a scheme with no token', () => {
    expect(parseBearer('Bearer')).toBeNull();
    expect(parseBearer('Bearer   ')).toBeNull();
  });
});

describe('formatBearer', () => {
  it('formats a token as a Bearer header', () => {
    expect(formatBearer('abc')).toBe('Bearer abc');
  });

  it('round-trips with parseBearer', () => {
    const t = 'some.signed.token';
    expect(parseBearer(formatBearer(t))).toBe(t);
  });
});

describe('AuthError', () => {
  it('carries a kind and is an Error', () => {
    const e = new AuthError('expired', 'token expired');
    expect(e.kind).toBe('expired');
    expect(e).toBeInstanceOf(Error);
    expect(e.message).toBe('token expired');
  });

  it('supports all three kinds', () => {
    expect(new AuthError('malformed').kind).toBe('malformed');
    expect(new AuthError('unauthenticated').kind).toBe('unauthenticated');
  });
});
