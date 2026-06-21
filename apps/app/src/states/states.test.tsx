import { ApiError } from '@roamy/api-client';
import type { ItineraryT } from '@roamy/core';
import { render, screen, userEvent } from '@testing-library/react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';

// Mock expo-linking (pulled in transitively via ResultScreen -> PlaceCard) so nothing opens
// a real URL during these state-render tests.
jest.mock('expo-linking', () => ({ openURL: jest.fn() }));

import { ResultScreen } from '@/components/ResultScreen';
import type { ItineraryQuery } from '@/hooks/useItineraryQuery';
import { useReveal } from '@/motion/reveal';
import { STATE_COPY } from '@/states/copy';
import { EmptyState } from '@/states/EmptyState';
import { ErrorState } from '@/states/ErrorState';
import { LoadingHero } from '@/states/LoadingHero';
import { SkeletonTimeline } from '@/states/SkeletonTimeline';

// renderHook for the reveal motion assertion (RNTL v14 -> awaitable).
import { renderHook } from '@testing-library/react-native';

const METRICS = {
  frame: { x: 0, y: 0, width: 390, height: 844 },
  insets: { top: 0, left: 0, right: 0, bottom: 0 },
};

function withSafeArea(node: React.ReactElement) {
  return <SafeAreaProvider initialMetrics={METRICS}>{node}</SafeAreaProvider>;
}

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
      ],
    },
  ],
};

function makeQuery(overrides: Partial<ItineraryQuery>): ItineraryQuery {
  return {
    status: 'idle',
    data: undefined,
    error: undefined,
    run: jest.fn(),
    retry: jest.fn(),
    ...overrides,
  };
}

// ─────────────────────────────────────────────────────────────────────────────
describe('loading state (SkeletonTimeline + LoadingHero)', () => {
  it('SkeletonTimeline renders multiple skeleton card placeholders (not a bare spinner)', async () => {
    await render(<SkeletonTimeline count={3} reduceMotion />);
    expect(screen.getByTestId('skeleton-timeline')).toBeTruthy();
    expect(screen.getAllByTestId('skeleton-card').length).toBe(3);
    // mirrors PlaceCard geometry -> multiple skeleton blocks present
    expect(screen.getAllByTestId('skeleton-block').length).toBeGreaterThan(3);
  });

  it('LoadingHero renders the exact UI-SPEC loading copy line', async () => {
    await render(<LoadingHero reduceMotion />);
    expect(screen.getByTestId('loading-hero')).toBeTruthy();
    expect(
      screen.getByText('AI 正在排程 · 挑选地点 · 安排时段（约 10–20 秒）'),
    ).toBeTruthy();
    // and it equals the centralized copy constant (anti-drift)
    expect(screen.getByText(STATE_COPY.loading)).toBeTruthy();
  });
});

// ─────────────────────────────────────────────────────────────────────────────
describe('empty state', () => {
  it('renders heading "还没有行程" and the exact empty body', async () => {
    await render(<EmptyState onPlan={jest.fn()} />);
    expect(screen.getByText('还没有行程')).toBeTruthy();
    expect(
      screen.getByText('填一下目的地和偏好，让 AI 为你排出第一份逐日计划。'),
    ).toBeTruthy();
  });

  it('CTA invokes onPlan (routes to 规划)', async () => {
    const onPlan = jest.fn();
    const user = userEvent.setup();
    await render(<EmptyState onPlan={onPlan} />);
    await user.press(screen.getByLabelText(STATE_COPY.emptyCta));
    expect(onPlan).toHaveBeenCalledTimes(1);
  });
});

// ─────────────────────────────────────────────────────────────────────────────
describe('error state', () => {
  it('renders "生成没成功" and the exact reassuring body — never the raw error', async () => {
    await render(<ErrorState onRetry={jest.fn()} />);
    expect(screen.getByText('生成没成功')).toBeTruthy();
    expect(
      screen.getByText(
        '网络或服务出了点问题。你的偏好都还在 —— 再试一次就好。',
      ),
    ).toBeTruthy();
  });

  it('pressing "↻ 重试" calls onRetry', async () => {
    const onRetry = jest.fn();
    const user = userEvent.setup();
    await render(<ErrorState onRetry={onRetry} />);
    await user.press(screen.getByLabelText(STATE_COPY.retry));
    expect(onRetry).toHaveBeenCalledTimes(1);
  });
});

// ─────────────────────────────────────────────────────────────────────────────
describe('reveal motion (Reduce Motion aware)', () => {
  it('returns static (no-transform) styles when Reduce Motion is enabled', async () => {
    const { result } = await renderHook(() => useReveal(0, true));
    expect(result.current.opacity).toBe(1);
    expect(result.current.transform).toBeUndefined();
  });

  it('returns an animated rise (transform present) when Reduce Motion is off', async () => {
    const { result } = await renderHook(() => useReveal(0, false));
    expect(result.current.transform).toBeDefined();
  });
});

// ─────────────────────────────────────────────────────────────────────────────
describe('ResultScreen status switch', () => {
  it('renders SkeletonTimeline + LoadingHero on loading', async () => {
    await render(withSafeArea(<ResultScreen query={makeQuery({ status: 'loading' })} />));
    expect(screen.getByTestId('skeleton-timeline')).toBeTruthy();
    expect(screen.getByTestId('loading-hero')).toBeTruthy();
  });

  it('renders ErrorState on error and wires 重试 to query.retry', async () => {
    const retry = jest.fn();
    const user = userEvent.setup();
    await render(
      withSafeArea(
        <ResultScreen
          query={makeQuery({
            status: 'error',
            error: new ApiError('server_error'),
            retry,
          })}
        />,
      ),
    );
    expect(screen.getByTestId('error-state')).toBeTruthy();
    // fixed reassuring copy only — no raw ApiError detail leaked (T-04-10)
    expect(screen.getByText(STATE_COPY.errorHeading)).toBeTruthy();
    await user.press(screen.getByLabelText(STATE_COPY.retry));
    expect(retry).toHaveBeenCalledTimes(1);
  });

  it('renders EmptyState on idle (no input yet)', async () => {
    await render(withSafeArea(<ResultScreen query={makeQuery({ status: 'idle' })} />));
    expect(screen.getByTestId('empty-state')).toBeTruthy();
    expect(screen.getByText('还没有行程')).toBeTruthy();
  });

  it('renders the timeline on success (with days)', async () => {
    await render(
      withSafeArea(<ResultScreen query={makeQuery({ status: 'success', data: FIXTURE })} />),
    );
    expect(screen.getByText('清水寺')).toBeTruthy();
    expect(screen.getByText('09:00')).toBeTruthy();
    // not a state placeholder
    expect(screen.queryByTestId('empty-state')).toBeNull();
    expect(screen.queryByTestId('skeleton-timeline')).toBeNull();
  });
});
