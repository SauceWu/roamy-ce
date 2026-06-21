import { saveItinerary } from '@roamy/api-client';
import type { ItineraryT } from '@roamy/core';
import { router } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';

import { apiConfig } from '@/auth/apiConfig';
import { useAuth } from '@/auth/AuthProvider';

// useItinerarySave — the login-GATED save action behind the ResultScreen save button
// (success criterion 3 / T-09-06: a protected action while anonymous routes to /login,
// it is NEVER a silent 401).
//
//   anon   → router.push('/login')        (login gate — bring the user to the login screen)
//   authed → saveItinerary(it, apiConfig) → 'saved' on 201 (button switches to "已保存")
//
// The network lives only in api-client; this hook just decides gate-vs-save and tracks the
// button state. apiConfig carries the client-level Bearer provider (set once by AuthProvider).
export type SaveState = 'idle' | 'saving' | 'saved' | 'error';

export interface ItinerarySave {
  saveState: SaveState;
  /** Save the given itinerary, or route to /login when anonymous. */
  save: (itinerary: ItineraryT) => void;
}

/**
 * @param itineraryKey identity of the itinerary currently shown (NT-02). The 行程 tab is kept
 *   alive by Expo Router, so without this the button would stay "已保存" after the user generates
 *   a fresh trip. Wire it to the itinerary identity (e.g. the live query's data) so saveState
 *   resets to 'idle' whenever a NEW itinerary is shown.
 */
export function useItinerarySave(itineraryKey?: ItineraryT | null): ItinerarySave {
  const { status } = useAuth();
  const [saveState, setSaveState] = useState<SaveState>('idle');

  // Reset to idle whenever a new itinerary is shown — a fresh trip must not inherit the
  // previous trip's "已保存" state on a kept-alive tab (NT-02).
  useEffect(() => {
    setSaveState('idle');
  }, [itineraryKey]);

  const save = useCallback(
    (itinerary: ItineraryT) => {
      // Auth still hydrating (reading the persisted token): silently wait — do NOT route a
      // returning logged-in user to /login just because their token hasn't loaded yet (BL-02).
      if (status === 'loading') return;
      // Login gate: genuinely anonymous → go to the login screen (NOT a silent 401).
      if (status === 'anon') {
        router.push('/login');
        return;
      }
      if (saveState === 'saving' || saveState === 'saved') return;
      setSaveState('saving');
      saveItinerary(itinerary, apiConfig)
        .then(() => setSaveState('saved'))
        .catch(() => setSaveState('error'));
    },
    [status, saveState],
  );

  return { saveState, save };
}
