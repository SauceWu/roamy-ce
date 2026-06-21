import { act, renderHook, waitFor } from '@testing-library/react-native';
import type { ItineraryT } from '@roamy/core';

// useItinerarySave delegates the network to @roamy/api-client.saveItinerary and gates on the
// auth status. These tests prove the BL-02 fix: a tap during auth hydration (status==='loading')
// neither saves NOR routes to /login — it silently waits for the persisted token to load.

const mockSave = jest.fn();
jest.mock('@roamy/api-client', () => {
  const actual = jest.requireActual('@roamy/api-client');
  return {
    ...actual,
    saveItinerary: (...args: unknown[]) => mockSave(...args),
    resolveBaseUrl: () => 'http://localhost:3000',
  };
});

const mockPush = jest.fn();
jest.mock('expo-router', () => ({
  router: { push: (...a: unknown[]) => mockPush(...a) },
}));

const mockAuthStatus = { current: 'authed' as 'loading' | 'anon' | 'authed' };
jest.mock('@/auth/AuthProvider', () => ({
  useAuth: () => ({ status: mockAuthStatus.current }),
}));

import { useItinerarySave } from './useItinerarySave';

const ITINERARY: ItineraryT = {
  destination: '京都',
  title: '京都 3 日',
  summary: null,
  days: [{ day: 1, area: null, summary: null, items: [] }],
};

describe('useItinerarySave', () => {
  beforeEach(() => {
    mockSave.mockReset();
    mockPush.mockReset();
    mockAuthStatus.current = 'authed';
  });

  it('save() during auth hydration (status="loading"): neither saves nor routes to /login', async () => {
    mockAuthStatus.current = 'loading';
    const { result } = await renderHook(() => useItinerarySave());

    await act(async () => {
      result.current.save(ITINERARY);
    });

    // BL-02: silent wait — no network, no /login route, button stays idle.
    expect(mockSave).not.toHaveBeenCalled();
    expect(mockPush).not.toHaveBeenCalled();
    expect(result.current.saveState).toBe('idle');
  });

  it('save() when anonymous routes to /login and does NOT save', async () => {
    mockAuthStatus.current = 'anon';
    const { result } = await renderHook(() => useItinerarySave());

    await act(async () => {
      result.current.save(ITINERARY);
    });

    expect(mockPush).toHaveBeenCalledWith('/login');
    expect(mockSave).not.toHaveBeenCalled();
  });

  it('save() when authed saves the itinerary and switches to "saved"', async () => {
    mockAuthStatus.current = 'authed';
    mockSave.mockResolvedValueOnce(undefined);
    const { result } = await renderHook(() => useItinerarySave());

    await act(async () => {
      result.current.save(ITINERARY);
    });

    await waitFor(() => expect(result.current.saveState).toBe('saved'));
    expect(mockSave).toHaveBeenCalledWith(ITINERARY, expect.anything());
    expect(mockPush).not.toHaveBeenCalled();
  });

  it('resets saveState to "idle" when a NEW itinerary identity is shown (NT-02)', async () => {
    mockAuthStatus.current = 'authed';
    mockSave.mockResolvedValueOnce(undefined);
    const NEXT: ItineraryT = { ...ITINERARY, destination: '大阪', title: '大阪 2 日' };

    const { result, rerender } = await renderHook(
      ({ key }: { key: ItineraryT }) => useItinerarySave(key),
      { initialProps: { key: ITINERARY } },
    );

    await act(async () => {
      result.current.save(ITINERARY);
    });
    await waitFor(() => expect(result.current.saveState).toBe('saved'));

    // A fresh trip is generated/shown → the kept-alive button must NOT stay "已保存".
    await act(async () => {
      rerender({ key: NEXT });
    });
    expect(result.current.saveState).toBe('idle');
  });
});
