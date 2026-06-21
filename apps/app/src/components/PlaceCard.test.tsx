import { mapsDeeplink } from '@roamy/api-client';
import type { ItineraryItemT } from '@roamy/core';
import { render, screen, userEvent } from '@testing-library/react-native';

// Mock expo-linking so we can assert the per-place 导航 deeplink without opening a real URL
// (same范式 as ResultScreen.test.tsx).
const mockOpenURL = jest.fn();
jest.mock('expo-linking', () => ({
  openURL: (url: string) => mockOpenURL(url),
}));

import { PlaceCard } from './PlaceCard';

// Item WITH a mapsQuery -> mapsDeeplink returns a URL -> 导航 control renders.
const ITEM_WITH_LINK: ItineraryItemT = {
  time: '09:00',
  title: '清水寺',
  type: 'sight',
  durationMin: 90,
  priceLevel: '$$',
  description: '清晨人少',
  lat: null,
  lng: null,
  mapsQuery: '清水寺 京都',
};

// rest-type item with NO mapsQuery AND no coords -> mapsDeeplink returns null -> no 导航.
const ITEM_NO_LINK: ItineraryItemT = {
  time: '12:00',
  title: '午间休息',
  type: 'rest',
  durationMin: 30,
  priceLevel: null,
  description: null,
  lat: null,
  lng: null,
  mapsQuery: null,
};

describe('PlaceCard per-place 导航 (regression lock)', () => {
  beforeEach(() => mockOpenURL.mockReset());

  it('renders a 导航 control and opens mapsDeeplink(item) on press', async () => {
    const user = userEvent.setup();
    await render(<PlaceCard item={ITEM_WITH_LINK} />);

    const btn = screen.getByLabelText('导航到 清水寺');
    expect(btn).toBeTruthy();

    await user.press(btn);
    const expected = mapsDeeplink(ITEM_WITH_LINK);
    expect(expected).toBeTruthy();
    expect(mockOpenURL).toHaveBeenCalledTimes(1);
    expect(mockOpenURL).toHaveBeenCalledWith(expected);
  });

  it('hides the 导航 control when the item has no deeplink, never opens (graceful degrade)', async () => {
    await render(<PlaceCard item={ITEM_NO_LINK} />);

    expect(mapsDeeplink(ITEM_NO_LINK)).toBeNull();
    expect(screen.queryByLabelText('导航到 午间休息')).toBeNull();
    expect(mockOpenURL).not.toHaveBeenCalled();
  });
});
