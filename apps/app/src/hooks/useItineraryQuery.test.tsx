import { act, renderHook, waitFor } from '@testing-library/react-native';
import type { ItineraryInputT, ItineraryT } from '@roamy/core';

// --- Mock @roamy/api-client: the hook must delegate ALL network work here (MOB-02). ---
// The real ApiError class is kept so `instanceof ApiError` branching is exercised.
const mockPlanItinerary = jest.fn();
jest.mock('@roamy/api-client', () => {
  const actual = jest.requireActual('@roamy/api-client');
  return {
    ...actual,
    planItinerary: (...args: unknown[]) => mockPlanItinerary(...args),
    resolveBaseUrl: () => 'http://localhost:3000',
  };
});

import { ApiError } from '@roamy/api-client';

import { useItineraryQuery } from './useItineraryQuery';

const INPUT: ItineraryInputT = {
  destination: '京都',
  days: 3,
  interests: ['美食'],
  pace: 'balanced',
};

const ITINERARY: ItineraryT = {
  destination: '京都',
  title: '京都 3 日',
  summary: null,
  days: [{ day: 1, area: null, summary: null, items: [] }],
};

describe('useItineraryQuery', () => {
  beforeEach(() => {
    mockPlanItinerary.mockReset();
  });

  it('starts idle and does not call the client at mount', async () => {
    const { result } = await renderHook(() => useItineraryQuery());
    expect(result.current.status).toBe('idle');
    expect(mockPlanItinerary).not.toHaveBeenCalled();
  });

  it('run(input): idle -> loading -> success with data on resolve', async () => {
    // A deferred promise lets us observe the loading state before resolving.
    let resolveFn!: (v: ItineraryT) => void;
    mockPlanItinerary.mockImplementationOnce(
      () => new Promise<ItineraryT>((resolve) => { resolveFn = resolve; }),
    );
    const { result } = await renderHook(() => useItineraryQuery());

    await act(async () => {
      result.current.run(INPUT);
    });
    expect(result.current.status).toBe('loading');

    await act(async () => {
      resolveFn(ITINERARY);
    });
    await waitFor(() => expect(result.current.status).toBe('success'));
    expect(result.current.data).toEqual(ITINERARY);
    // delegated to api-client with the resolved base URL + an abort signal
    expect(mockPlanItinerary).toHaveBeenCalledTimes(1);
    expect(mockPlanItinerary.mock.calls[0][0]).toEqual(INPUT);
    expect(mockPlanItinerary.mock.calls[0][1].baseUrl).toBe('http://localhost:3000');
    expect(mockPlanItinerary.mock.calls[0][1].signal).toBeInstanceOf(AbortSignal);
  });

  it('run(input): -> error carrying the ApiError on reject', async () => {
    mockPlanItinerary.mockRejectedValueOnce(new ApiError('server_error', { status: 500 }));
    const { result } = await renderHook(() => useItineraryQuery());

    await act(async () => {
      result.current.run(INPUT);
    });
    await waitFor(() => expect(result.current.status).toBe('error'));

    expect(result.current.error).toBeInstanceOf(ApiError);
    expect(result.current.error?.kind).toBe('server_error');
  });

  it('retry() re-invokes planItinerary with the last input', async () => {
    mockPlanItinerary.mockRejectedValueOnce(new ApiError('network'));
    const { result } = await renderHook(() => useItineraryQuery());

    await act(async () => {
      result.current.run(INPUT);
    });
    await waitFor(() => expect(result.current.status).toBe('error'));

    mockPlanItinerary.mockResolvedValueOnce(ITINERARY);
    await act(async () => {
      result.current.retry();
    });
    await waitFor(() => expect(result.current.status).toBe('success'));

    expect(mockPlanItinerary).toHaveBeenCalledTimes(2);
    expect(mockPlanItinerary.mock.calls[1][0]).toEqual(INPUT);
  });
});
