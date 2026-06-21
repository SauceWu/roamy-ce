import { act, renderHook, waitFor } from '@testing-library/react-native';
import type { ReactNode } from 'react';

// --- Mock @roamy/api-client: AuthProvider must delegate ALL network work here. ---
// The real ApiError is kept so `instanceof ApiError` branching is exercised.
const mockLogin = jest.fn();
const mockRegister = jest.fn();
const mockTelegramLogin = jest.fn();
jest.mock('@roamy/api-client', () => {
  const actual = jest.requireActual('@roamy/api-client');
  return {
    ...actual,
    resolveBaseUrl: () => 'http://localhost:3000',
    login: (...args: unknown[]) => mockLogin(...args),
    register: (...args: unknown[]) => mockRegister(...args),
    telegramLogin: (...args: unknown[]) => mockTelegramLogin(...args),
  };
});

import { ApiError } from '@roamy/api-client';

import { apiConfig, setAuthToken } from './apiConfig';
import { AuthProvider, useAuth } from './AuthProvider';
import type { TokenStore } from './tokenStore';

function makeMockStore(initial: string | null = null): TokenStore & {
  get: jest.Mock;
  set: jest.Mock;
  clear: jest.Mock;
} {
  let value = initial;
  return {
    get: jest.fn(async () => value),
    set: jest.fn(async (t: string) => {
      value = t;
    }),
    clear: jest.fn(async () => {
      value = null;
    }),
  };
}

function wrapperWith(store: TokenStore) {
  return ({ children }: { children: ReactNode }) => <AuthProvider store={store}>{children}</AuthProvider>;
}

describe('AuthProvider', () => {
  beforeEach(() => {
    mockLogin.mockReset();
    mockRegister.mockReset();
    mockTelegramLogin.mockReset();
    setAuthToken(null); // reset the singleton between tests
  });

  it('loads a persisted token on mount → authed + injects the Bearer provider', async () => {
    const store = makeMockStore('persisted-token');
    const { result } = await renderHook(() => useAuth(), { wrapper: wrapperWith(store) });

    await waitFor(() => expect(result.current.status).toBe('authed'));
    expect(store.get).toHaveBeenCalled();
    expect(result.current.token).toBe('persisted-token');
    expect(result.current.user).toEqual({ loggedIn: true });
    // The api-client client-level provider now yields the Bearer header.
    expect(apiConfig.getAuthHeader?.()).toEqual({ Authorization: 'Bearer persisted-token' });
  });

  it('no persisted token on mount → anon + provider returns undefined', async () => {
    const store = makeMockStore(null);
    const { result } = await renderHook(() => useAuth(), { wrapper: wrapperWith(store) });

    await waitFor(() => expect(result.current.status).toBe('anon'));
    expect(result.current.token).toBeNull();
    expect(result.current.user).toBeNull();
    expect(apiConfig.getAuthHeader?.()).toBeUndefined();
  });

  it('login success writes the token to the store + sets the provider + authed', async () => {
    const store = makeMockStore(null);
    mockLogin.mockResolvedValueOnce({ token: 'fresh-token' });
    const { result } = await renderHook(() => useAuth(), { wrapper: wrapperWith(store) });
    await waitFor(() => expect(result.current.status).toBe('anon'));

    await act(async () => {
      await result.current.login({ email: 'a@b.com', phone: null, password: 'pw-secret-1' });
    });

    expect(mockLogin).toHaveBeenCalledTimes(1);
    expect(store.set).toHaveBeenCalledWith('fresh-token');
    expect(result.current.status).toBe('authed');
    expect(result.current.token).toBe('fresh-token');
    expect(apiConfig.getAuthHeader?.()).toEqual({ Authorization: 'Bearer fresh-token' });
  });

  it('logout clears the store + provider + returns to anon', async () => {
    const store = makeMockStore('persisted-token');
    const { result } = await renderHook(() => useAuth(), { wrapper: wrapperWith(store) });
    await waitFor(() => expect(result.current.status).toBe('authed'));

    await act(async () => {
      await result.current.logout();
    });

    expect(store.clear).toHaveBeenCalled();
    expect(result.current.status).toBe('anon');
    expect(result.current.token).toBeNull();
    expect(apiConfig.getAuthHeader?.()).toBeUndefined();
  });

  it('login failure (unauthorized) keeps status anon and exposes the error', async () => {
    const store = makeMockStore(null);
    mockLogin.mockRejectedValueOnce(new ApiError('unauthorized', { error: 'bad' }));
    const { result } = await renderHook(() => useAuth(), { wrapper: wrapperWith(store) });
    await waitFor(() => expect(result.current.status).toBe('anon'));

    await act(async () => {
      await expect(
        result.current.login({ email: 'a@b.com', phone: null, password: 'wrong-pass-1' }),
      ).rejects.toBeInstanceOf(ApiError);
    });

    expect(result.current.status).toBe('anon');
    expect(result.current.token).toBeNull();
    expect(result.current.error?.kind).toBe('unauthorized');
    expect(store.set).not.toHaveBeenCalled();
    expect(apiConfig.getAuthHeader?.()).toBeUndefined();
  });
});
