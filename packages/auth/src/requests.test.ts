import { describe, it, expect } from 'vitest';
import { CredentialsInput, TelegramLoginInput } from './requests.js';

describe('CredentialsInput', () => {
  it('passes with email and no phone', () => {
    const r = CredentialsInput.safeParse({
      email: 'a@b.com',
      phone: null,
      password: 'longenough',
    });
    expect(r.success).toBe(true);
  });

  it('passes with phone and no email', () => {
    const r = CredentialsInput.safeParse({
      email: null,
      phone: '+8613800000000',
      password: 'longenough',
    });
    expect(r.success).toBe(true);
  });

  it('fails when both email and phone are null', () => {
    const r = CredentialsInput.safeParse({
      email: null,
      phone: null,
      password: 'longenough',
    });
    expect(r.success).toBe(false);
  });

  it('fails when password is shorter than 8 chars', () => {
    const r = CredentialsInput.safeParse({
      email: 'a@b.com',
      phone: null,
      password: 'short',
    });
    expect(r.success).toBe(false);
  });
});

describe('TelegramLoginInput', () => {
  it('passes with non-empty initData', () => {
    expect(TelegramLoginInput.safeParse({ initData: 'query_id=abc' }).success).toBe(true);
  });

  it('fails with empty initData', () => {
    expect(TelegramLoginInput.safeParse({ initData: '' }).success).toBe(false);
  });
});
