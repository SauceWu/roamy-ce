import type { ItineraryT } from '@roamy/core';
import type { SavedItinerary } from '@roamy/api-client';
import { render, screen, userEvent, waitFor } from '@testing-library/react-native';
import { Alert } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';

// favorites.test lives in __tests__ (NOT in app/) so expo-router never treats it as a route
// (a `.test.tsx` colocated under app/ would be exported as a navigable web route + shipped in
// the production bundle). Jest still discovers it here. It imports the 收藏 route screen directly.

const mockList = jest.fn();
const mockDelete = jest.fn();
jest.mock('@roamy/api-client', () => {
  const actual = jest.requireActual('@roamy/api-client');
  return {
    ...actual,
    resolveBaseUrl: () => 'http://localhost:3000',
    listItineraries: (...a: unknown[]) => mockList(...a),
    deleteItinerary: (...a: unknown[]) => mockDelete(...a),
  };
});

jest.mock('expo-router', () => ({
  router: { push: jest.fn(), navigate: jest.fn() },
}));

const mockAuthStatus = { current: 'authed' as 'loading' | 'anon' | 'authed' };
jest.mock('@/auth/AuthProvider', () => ({
  useAuth: () => ({ status: mockAuthStatus.current }),
}));

import FavoritesScreen from '../app/(tabs)/favorites';

function makeItinerary(title: string, destination: string, dayCount: number): ItineraryT {
  return {
    destination,
    title,
    summary: null,
    days: Array.from({ length: dayCount }, (_, i) => ({
      day: i + 1,
      area: null,
      summary: null,
      items: [],
    })),
  };
}

// Server returns NEWEST-FIRST. We assert the screen renders them in that exact order
// (no client re-sort).
const SAVED: SavedItinerary[] = [
  { id: 'b2', createdAt: 200, itinerary: makeItinerary('大阪 2 日', '大阪', 2) },
  { id: 'a1', createdAt: 100, itinerary: makeItinerary('京都 3 日', '京都', 3) },
];

function renderFavorites() {
  return render(
    <SafeAreaProvider
      initialMetrics={{
        frame: { x: 0, y: 0, width: 390, height: 844 },
        insets: { top: 0, left: 0, right: 0, bottom: 0 },
      }}
    >
      <FavoritesScreen />
    </SafeAreaProvider>,
  );
}

describe('FavoritesScreen', () => {
  beforeEach(() => {
    mockList.mockReset();
    mockDelete.mockReset();
    mockAuthStatus.current = 'authed';
  });

  it('renders saved itineraries in the server (newest-first) order — no client re-sort', async () => {
    mockList.mockResolvedValueOnce(SAVED);
    await renderFavorites();

    await waitFor(() => expect(screen.getByText('大阪 2 日')).toBeTruthy());
    expect(screen.getByText('京都 3 日')).toBeTruthy();

    // Assert document order matches the server order (大阪 newest, before 京都).
    const all = screen.getAllByText(/日$/);
    expect(all.map((n) => n.props.children)).toEqual(['大阪 2 日', '京都 3 日']);
  });

  it('during auth hydration (status="loading") shows a loader, NOT the anon empty state, and does not list', async () => {
    mockAuthStatus.current = 'loading';
    await renderFavorites();

    // No listItineraries call while hydrating, and the anon EmptyState ("还没有行程") is NOT
    // shown (the returning logged-in user must not flash it). The loader is on screen instead.
    expect(mockList).not.toHaveBeenCalled();
    expect(screen.queryByText('还没有行程')).toBeNull();
    expect(screen.getByTestId('favorites-loading')).toBeTruthy();
  });

  it('delete failure surfaces an Alert and keeps the row', async () => {
    mockList.mockResolvedValueOnce(SAVED);
    mockDelete.mockRejectedValueOnce(new Error('network'));
    const alertSpy = jest.spyOn(Alert, 'alert').mockImplementation((_t, _m, buttons) => {
      // Confirmation dialog (has destructive button) → auto-confirm. The failure Alert
      // (no buttons) is just recorded by the spy.
      const confirm = buttons?.find((b) => b.style === 'destructive');
      confirm?.onPress?.();
    });

    const user = userEvent.setup();
    await renderFavorites();
    await waitFor(() => expect(screen.getByText('大阪 2 日')).toBeTruthy());

    await user.press(screen.getByLabelText('删除 大阪 2 日'));

    await waitFor(() => expect(alertSpy).toHaveBeenCalledWith('删除失败', '请稍后重试。'));
    // Row is kept (list remains the source of truth).
    expect(screen.getByText('大阪 2 日')).toBeTruthy();

    alertSpy.mockRestore();
  });

  it('delete with Alert confirmation calls deleteItinerary and removes the row', async () => {
    mockList.mockResolvedValueOnce(SAVED);
    mockDelete.mockResolvedValueOnce(undefined);
    // Auto-confirm: invoke the destructive button's onPress from the Alert spy.
    const alertSpy = jest.spyOn(Alert, 'alert').mockImplementation((_t, _m, buttons) => {
      const confirm = buttons?.find((b) => b.style === 'destructive');
      confirm?.onPress?.();
    });

    const user = userEvent.setup();
    await renderFavorites();
    await waitFor(() => expect(screen.getByText('大阪 2 日')).toBeTruthy());

    await user.press(screen.getByLabelText('删除 大阪 2 日'));

    expect(alertSpy).toHaveBeenCalled();
    expect(mockDelete).toHaveBeenCalledWith('b2', expect.anything());
    await waitFor(() => expect(screen.queryByText('大阪 2 日')).toBeNull());
    expect(screen.getByText('京都 3 日')).toBeTruthy();

    alertSpy.mockRestore();
  });
});
