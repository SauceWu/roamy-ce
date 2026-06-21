import { mapsDayDeeplink } from '@roamy/api-client';
import type { ItineraryDayT } from '@roamy/core';
import { render, screen, userEvent } from '@testing-library/react-native';

// Mock expo-linking so we can assert the 本日 deeplink without opening a real URL
// (same范式 as ResultScreen.test.tsx).
const mockOpenURL = jest.fn();
jest.mock('expo-linking', () => ({
  openURL: (url: string) => mockOpenURL(url),
}));

import { TimelineRail } from './TimelineRail';

const DESTINATION = '京都';

// A day with two usable place names (mapsQuery / title) -> mapsDayDeeplink returns a URL.
const DAY_WITH_PLACES: ItineraryDayT = {
  day: 1,
  area: '东山',
  summary: '古寺与街巷',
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
      title: '锦市场',
      type: 'food',
      durationMin: 60,
      priceLevel: '$',
      description: '街边小吃',
      lat: null,
      lng: null,
      mapsQuery: null,
    },
  ],
};

// A day whose items have NO mapsQuery AND no title -> mapsDayDeeplink returns null.
const DAY_NO_PLACES: ItineraryDayT = {
  day: 2,
  area: null,
  summary: null,
  items: [
    {
      time: '13:00',
      title: '',
      type: 'rest',
      durationMin: 30,
      priceLevel: null,
      description: null,
      lat: null,
      lng: null,
      mapsQuery: null,
    },
  ],
};

describe('TimelineRail 本日「在地图打开」', () => {
  beforeEach(() => mockOpenURL.mockReset());

  it('renders the 本日 control and opens mapsDayDeeplink(day, destination) on press', async () => {
    const user = userEvent.setup();
    await render(<TimelineRail day={DAY_WITH_PLACES} destination={DESTINATION} />);

    const btn = screen.getByLabelText('在地图打开第 1 天');
    expect(btn).toBeTruthy();

    await user.press(btn);
    const expected = mapsDayDeeplink(DAY_WITH_PLACES, DESTINATION);
    expect(expected).toBeTruthy();
    expect(mockOpenURL).toHaveBeenCalledTimes(1);
    expect(mockOpenURL).toHaveBeenCalledWith(expected);
  });

  it('hides the 本日 control when mapsDayDeeplink returns null (no usable place), never opens', async () => {
    await render(<TimelineRail day={DAY_NO_PLACES} destination={DESTINATION} />);

    expect(mapsDayDeeplink(DAY_NO_PLACES, DESTINATION)).toBeNull();
    expect(screen.queryByLabelText('在地图打开第 2 天')).toBeNull();
    expect(mockOpenURL).not.toHaveBeenCalled();
  });

  it('renders the day header (area/summary) alongside an accessible 本日 button', async () => {
    await render(<TimelineRail day={DAY_WITH_PLACES} destination={DESTINATION} />);

    expect(screen.getByText('东山')).toBeTruthy();
    expect(screen.getByText('古寺与街巷')).toBeTruthy();
    const btn = screen.getByLabelText('在地图打开第 1 天');
    expect(btn.props.accessibilityRole ?? btn.props.role).toBe('button');
  });
});
