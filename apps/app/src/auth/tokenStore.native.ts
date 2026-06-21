// Native TokenStore — backed by expo-secure-store (OS keystore: iOS Keychain / Android
// Keystore). This is the AUTH-04 mitigation (T-09-04): the session token is held in the
// platform secure enclave, NEVER in plaintext AsyncStorage. Metro resolves this file for
// iOS/Android when a consumer imports `./tokenStore`.
import * as SecureStore from 'expo-secure-store';

import type { TokenStore } from './tokenStore';

const TOKEN_KEY = 'roamy.session.token';

export const tokenStore: TokenStore = {
  get: () => SecureStore.getItemAsync(TOKEN_KEY),
  set: (token: string) => SecureStore.setItemAsync(TOKEN_KEY, token),
  clear: () => SecureStore.deleteItemAsync(TOKEN_KEY),
};
