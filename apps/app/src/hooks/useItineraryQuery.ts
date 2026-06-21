import { ApiError, planItinerary } from '@roamy/api-client';
import type { ItineraryInputT, ItineraryT } from '@roamy/core';
import { useCallback, useEffect, useRef, useState } from 'react';

import { withSignal } from '@/auth/apiConfig';

// useItineraryQuery — the app's single seam onto @roamy/api-client.planItinerary.
//
// The network call lives ONLY in api-client (MOB-02): this hook NEVER calls fetch.
// It exposes a small state machine + run()/retry(), aborts in-flight requests via an
// AbortController (so navigating away cancels), and never fires at module load.
export type ItineraryQueryStatus = 'idle' | 'loading' | 'success' | 'error';

export type ItineraryQuery = {
  status: ItineraryQueryStatus;
  data?: ItineraryT;
  error?: ApiError;
  run: (input: ItineraryInputT) => void;
  retry: () => void;
};

export function useItineraryQuery(): ItineraryQuery {
  const [status, setStatus] = useState<ItineraryQueryStatus>('idle');
  const [data, setData] = useState<ItineraryT | undefined>(undefined);
  const [error, setError] = useState<ApiError | undefined>(undefined);

  // The last submitted input (for retry) + the active controller (for cancellation).
  const lastInputRef = useRef<ItineraryInputT | null>(null);
  const controllerRef = useRef<AbortController | null>(null);

  const run = useCallback((input: ItineraryInputT) => {
    lastInputRef.current = input;
    // Cancel any in-flight request before starting a new one.
    controllerRef.current?.abort();
    const controller = new AbortController();
    controllerRef.current = controller;

    setStatus('loading');
    setData(undefined);
    setError(undefined);

    // Use the app's api-client singleton (client-level getAuthHeader) + this call's signal,
    // so /api/plan carries the Bearer token when logged in and stays anonymous otherwise.
    planItinerary(input, withSignal(controller.signal))
      .then((itinerary) => {
        if (controller.signal.aborted) return; // superseded/cancelled
        setData(itinerary);
        setStatus('success');
      })
      .catch((cause: unknown) => {
        if (controller.signal.aborted) return; // superseded/cancelled
        const apiError =
          cause instanceof ApiError ? cause : new ApiError('network', cause);
        setError(apiError);
        setStatus('error');
      });
  }, []);

  const retry = useCallback(() => {
    if (lastInputRef.current) run(lastInputRef.current);
  }, [run]);

  // Abort any in-flight request on unmount.
  useEffect(() => () => controllerRef.current?.abort(), []);

  return { status, data, error, run, retry };
}
