import { mapsDeeplink, typeMeta } from '@roamy/api-client';
import type { ItineraryT } from '@roamy/core';
import { render, screen, userEvent, waitFor } from '@testing-library/react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';

// Mock expo-linking so we can assert the 导航 deeplink without opening a real URL.
const mockOpenURL = jest.fn();
jest.mock('expo-linking', () => ({
  openURL: (url: string) => mockOpenURL(url),
}));

// Mock expo-router so we can assert the save login-gate routes to /login.
const mockPush = jest.fn();
jest.mock('expo-router', () => ({
  router: { push: (...a: unknown[]) => mockPush(...a) },
}));

// Mock api-client saveItinerary so the authed save path can be asserted without a network call.
const mockSaveItinerary = jest.fn();
jest.mock('@roamy/api-client', () => {
  const actual = jest.requireActual('@roamy/api-client');
  return {
    ...actual,
    resolveBaseUrl: () => 'http://localhost:3000',
    saveItinerary: (...a: unknown[]) => mockSaveItinerary(...a),
  };
});

// Mock useAuth so we can flip between anon and authed for the save login-gate paths.
const mockAuthStatus = { current: 'anon' as 'anon' | 'authed' };
jest.mock('@/auth/AuthProvider', () => ({
  useAuth: () => ({ status: mockAuthStatus.current }),
}));

import { ResultScreen } from './ResultScreen';
import { useItinerarySave } from '@/hooks/useItinerarySave';

// Fixture itinerary: 2 days; day 1 has a sight (with mapsQuery + duration + price) and a
// rest-type item (photoless/compact). day 2 has a food item.
const FIXTURE: ItineraryT = {
  destination: '京都',
  title: '京都 2 日',
  summary: null,
  days: [
    {
      day: 1,
      area: '东山',
      summary: null,
      items: [
        {
          time: '09:00',
          title: '清水寺',
          type: 'sight',
          durationMin: 90,
          priceLevel: '$$',
          description: '清晨人少',
          lat: null,
          lng: null,
          mapsQuery: '清水寺 京都',
        },
        {
          time: '12:00',
          title: '午间休息',
          type: 'rest',
          durationMin: 30,
          priceLevel: null,
          description: null,
          lat: null,
          lng: null,
          mapsQuery: null,
        },
      ],
    },
    {
      day: 2,
      area: null,
      summary: null,
      items: [
        {
          time: '10:00',
          title: '锦市场',
          type: 'food',
          durationMin: 60,
          priceLevel: '$',
          description: '街边小吃',
          lat: null,
          lng: null,
          mapsQuery: '锦市场',
        },
      ],
    },
  ],
};

function renderResult() {
  return render(
    <SafeAreaProvider
      initialMetrics={{
        frame: { x: 0, y: 0, width: 390, height: 844 },
        insets: { top: 0, left: 0, right: 0, bottom: 0 },
      }}
    >
      <ResultScreen itinerary={FIXTURE} />
    </SafeAreaProvider>,
  );
}

describe('ResultScreen', () => {
  beforeEach(() => mockOpenURL.mockReset());

  it('renders a DaySelector pill per itinerary day', async () => {
    await renderResult();
    expect(screen.getByLabelText('第 1 天，2 个地点')).toBeTruthy();
    expect(screen.getByLabelText('第 2 天，1 个地点')).toBeTruthy();
  });

  it('renders PlaceCards with time, formatDuration output, price chip, and a 导航 control', async () => {
    await renderResult();
    expect(screen.getByText('09:00')).toBeTruthy();
    expect(screen.getByText('清水寺')).toBeTruthy();
    expect(screen.getByText('1.5h')).toBeTruthy(); // formatDuration(90)
    expect(screen.getByText('$$')).toBeTruthy(); // priceLabel
    expect(screen.getByLabelText('导航到 清水寺')).toBeTruthy();
  });

  it('timeline node color equals typeMeta[type].hue', async () => {
    await renderResult();
    const sightNode = screen.getByTestId('node-sight');
    const restNode = screen.getByTestId('node-rest');
    const sightStyle = Array.isArray(sightNode.props.style)
      ? Object.assign({}, ...sightNode.props.style.flat())
      : sightNode.props.style;
    const restStyle = Array.isArray(restNode.props.style)
      ? Object.assign({}, ...restNode.props.style.flat())
      : restNode.props.style;
    expect(sightStyle.backgroundColor).toBe(typeMeta.sight.hue);
    expect(restStyle.backgroundColor).toBe(typeMeta.rest.hue);
  });

  it('a rest-type item renders (photoless/compact) without a 导航 control (no deeplink)', async () => {
    await renderResult();
    expect(screen.getByText('午间休息')).toBeTruthy();
    // rest item has no mapsQuery/coords -> no 导航 button for it
    expect(screen.queryByLabelText('导航到 午间休息')).toBeNull();
  });

  it('导航 invokes expo-linking openURL with the mapsDeeplink URL', async () => {
    const user = userEvent.setup();
    await renderResult();
    await user.press(screen.getByLabelText('导航到 清水寺'));
    const expected = mapsDeeplink(FIXTURE.days[0].items[0]);
    expect(mockOpenURL).toHaveBeenCalledWith(expected);
  });
});

// Save button login gate: a harness wires the real useItinerarySave (which reads the mocked
// useAuth + calls mocked router/saveItinerary) into ResultScreen, exactly like trip.tsx.
function SaveHarness({ itinerary }: { itinerary: ItineraryT }) {
  const { save, saveState } = useItinerarySave();
  return <ResultScreen itinerary={itinerary} onSave={save} saveState={saveState} />;
}

function renderSaveHarness() {
  return render(
    <SafeAreaProvider
      initialMetrics={{
        frame: { x: 0, y: 0, width: 390, height: 844 },
        insets: { top: 0, left: 0, right: 0, bottom: 0 },
      }}
    >
      <SaveHarness itinerary={FIXTURE} />
    </SafeAreaProvider>,
  );
}

describe('ResultScreen save button (login gate)', () => {
  beforeEach(() => {
    mockPush.mockReset();
    mockSaveItinerary.mockReset();
    mockAuthStatus.current = 'anon';
  });

  it('anonymous: tapping save routes to /login (NOT a silent 401)', async () => {
    mockAuthStatus.current = 'anon';
    const user = userEvent.setup();
    await renderSaveHarness();

    await user.press(screen.getByLabelText('保存到收藏'));

    expect(mockPush).toHaveBeenCalledWith('/login');
    expect(mockSaveItinerary).not.toHaveBeenCalled();
  });

  it('authed: tapping save calls saveItinerary and switches the button to "已保存"', async () => {
    mockAuthStatus.current = 'authed';
    mockSaveItinerary.mockResolvedValueOnce({ id: 's1', createdAt: 1, itinerary: FIXTURE });
    const user = userEvent.setup();
    await renderSaveHarness();

    await user.press(screen.getByLabelText('保存到收藏'));

    expect(mockSaveItinerary).toHaveBeenCalledTimes(1);
    expect(mockSaveItinerary.mock.calls[0][0]).toEqual(FIXTURE);
    expect(mockPush).not.toHaveBeenCalled();
    await waitFor(() => expect(screen.getByLabelText('已保存')).toBeTruthy());
  });
});
