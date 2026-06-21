import { ApiError, login as apiLogin, register as apiRegister, telegramLogin as apiTelegramLogin } from '@roamy/api-client';
import type { CredentialsInputT, TelegramLoginInputT } from '@roamy/auth';
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import type { ReactNode } from 'react';

import { apiConfig, setAuthToken } from '@/auth/apiConfig';
import { tokenStore as defaultTokenStore } from '@/auth/tokenStore';
import type { TokenStore } from '@/auth/tokenStore';

// AuthProvider — the app-level auth context/store (AUTH-04 / AUTH-05).
//
// Holds { status, token, user } and exposes login / register / telegramLogin / logout. On
// mount it loads the persisted token from the platform tokenStore (native = expo-secure-store
// OS keystore, web = localStorage), wires it into the @roamy/api-client client-level
// getAuthHeader provider (set ONCE via setAuthToken), and enters the authed state — so mobile
// keeps the user logged in across app launches (AUTH-04) without re-entering credentials.
//
// `user` is a MINIMAL identity derived from having a token (the token is opaque — we do NOT
// decode it client-side). profile.tsx shows "已登录"; a real /me lookup is out of scope here.

export type AuthStatus = 'loading' | 'authed' | 'anon';

export interface AuthUser {
  /** Minimal logged-in marker. The token is opaque; no client-side decode. */
  loggedIn: true;
}

export interface AuthContextValue {
  status: AuthStatus;
  token: string | null;
  user: AuthUser | null;
  /** Last auth failure (e.g. bad credentials → friendly message in login.tsx). Cleared on success. */
  error: ApiError | null;
  login: (input: CredentialsInputT) => Promise<void>;
  register: (input: CredentialsInputT) => Promise<void>;
  telegramLogin: (input: TelegramLoginInputT) => Promise<void>;
  logout: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export interface AuthProviderProps {
  children: ReactNode;
  /** Injectable for tests; defaults to the platform tokenStore (Metro-resolved). */
  store?: TokenStore;
}

export function AuthProvider({ children, store = defaultTokenStore }: AuthProviderProps) {
  const [status, setStatus] = useState<AuthStatus>('loading');
  const [token, setToken] = useState<string | null>(null);
  const [error, setError] = useState<ApiError | null>(null);
  const storeRef = useRef(store);
  storeRef.current = store;

  // Apply a token to BOTH the api-client provider and local state, then persist (or clear).
  const applyToken = useCallback(async (next: string | null) => {
    setAuthToken(next); // client-level provider — set once, every protected call reuses it
    setToken(next);
    if (next) {
      await storeRef.current.set(next);
      setStatus('authed');
    } else {
      await storeRef.current.clear();
      setStatus('anon');
    }
  }, []);

  // Startup load: read the persisted token → wire provider → authed (or anon).
  useEffect(() => {
    let cancelled = false;
    void (async () => {
      const persisted = await storeRef.current.get();
      if (cancelled) return;
      setAuthToken(persisted ?? null);
      setToken(persisted ?? null);
      setStatus(persisted ? 'authed' : 'anon');
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  const runTokenCall = useCallback(
    async (call: () => Promise<{ token: string }>) => {
      setError(null);
      try {
        const { token: issued } = await call();
        await applyToken(issued);
      } catch (cause) {
        const apiError = cause instanceof ApiError ? cause : new ApiError('network', cause);
        setError(apiError);
        throw apiError; // let the screen react (it also reads context.error)
      }
    },
    [applyToken],
  );

  const login = useCallback(
    (input: CredentialsInputT) => runTokenCall(() => apiLogin(input, apiConfig)),
    [runTokenCall],
  );
  const register = useCallback(
    (input: CredentialsInputT) => runTokenCall(() => apiRegister(input, apiConfig)),
    [runTokenCall],
  );
  const telegramLogin = useCallback(
    (input: TelegramLoginInputT) => runTokenCall(() => apiTelegramLogin(input, apiConfig)),
    [runTokenCall],
  );

  const logout = useCallback(async () => {
    setError(null);
    await applyToken(null);
  }, [applyToken]);

  const value = useMemo<AuthContextValue>(
    () => ({
      status,
      token,
      user: token ? { loggedIn: true } : null,
      error,
      login,
      register,
      telegramLogin,
      logout,
    }),
    [status, token, error, login, register, telegramLogin, logout],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return ctx;
}
