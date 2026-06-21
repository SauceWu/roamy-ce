import { render, screen, userEvent } from '@testing-library/react-native';
import type { ItineraryInputT } from '@roamy/core';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import {
  buildInput,
  DEFAULT_FORM_STATE,
  FORM_TITLE,
  FormScreen,
  INTEREST_OPTIONS,
} from './FormScreen';
import { CTA_COPY } from './StickyCTA';

// SafeAreaProvider is required by FormScreen's useSafeAreaInsets; wrap with an initial frame.
function renderForm(onSubmit: (i: ItineraryInputT) => void) {
  return render(
    <SafeAreaProvider
      initialMetrics={{
        frame: { x: 0, y: 0, width: 390, height: 844 },
        insets: { top: 0, left: 0, right: 0, bottom: 0 },
      }}
    >
      <FormScreen onSubmit={onSubmit} />
    </SafeAreaProvider>,
  );
}

describe('buildInput (form state -> ItineraryInput)', () => {
  it('builds a valid ItineraryInputT and clamps days to a positive integer', () => {
    const input = buildInput({ destination: '  东京  ', days: 0, interests: ['美食'], pace: 'packed' });
    expect(input.destination).toBe('东京');
    expect(input.days).toBeGreaterThanOrEqual(1);
    expect(Number.isInteger(input.days)).toBe(true);
    expect(input.interests).toEqual(['美食']);
    expect(input.pace).toBe('packed');
  });

  it('default state pace is one of the three closed pace values', () => {
    expect(['relaxed', 'balanced', 'packed']).toContain(DEFAULT_FORM_STATE.pace);
  });
});

describe('FormScreen', () => {
  it('renders the form title and the SOLID coral CTA copy', async () => {
    await renderForm(jest.fn());
    expect(screen.getByText(FORM_TITLE)).toBeTruthy();
    expect(screen.getByText(CTA_COPY)).toBeTruthy();
  });

  it('renders all interest chips (rounded-13 pills) and 3 pace options', async () => {
    await renderForm(jest.fn());
    for (const opt of INTEREST_OPTIONS) {
      expect(screen.getByText(opt)).toBeTruthy();
    }
    expect(screen.getByLabelText('节奏 轻松')).toBeTruthy();
    expect(screen.getByLabelText('节奏 适中')).toBeTruthy();
    expect(screen.getByLabelText('节奏 紧凑')).toBeTruthy();
  });

  it('icon-only stepper controls carry accessibility labels', async () => {
    await renderForm(jest.fn());
    expect(screen.getByLabelText('增加天数')).toBeTruthy();
    expect(screen.getByLabelText('减少天数')).toBeTruthy();
  });

  it('toggling an interest chip, stepping days, selecting pace, then submitting yields a valid ItineraryInputT', async () => {
    const user = userEvent.setup();
    const onSubmit = jest.fn();
    await renderForm(onSubmit);

    // destination (required for submit to fire)
    await user.type(screen.getByLabelText('目的地输入'), '京都');
    // toggle one interest on
    await user.press(screen.getByLabelText(`兴趣 ${INTEREST_OPTIONS[0]}`));
    // step days up once (default 3 -> 4)
    await user.press(screen.getByLabelText('增加天数'));
    // pick the packed pace
    await user.press(screen.getByLabelText('节奏 紧凑'));
    // submit
    await user.press(screen.getByLabelText('生成行程'));

    expect(onSubmit).toHaveBeenCalledTimes(1);
    const arg = onSubmit.mock.calls[0][0] as ItineraryInputT;
    expect(arg.destination).toBe('京都');
    expect(arg.days).toBe(4);
    expect(arg.interests).toContain(INTEREST_OPTIONS[0]);
    expect(arg.pace).toBe('packed');
  });

  it('does not submit with an empty destination', async () => {
    const user = userEvent.setup();
    const onSubmit = jest.fn();
    await renderForm(onSubmit);
    await user.press(screen.getByLabelText('生成行程'));
    expect(onSubmit).not.toHaveBeenCalled();
  });

  it('clamps the days stepper at the minimum of 1', async () => {
    const user = userEvent.setup();
    const onSubmit = jest.fn();
    await renderForm(onSubmit);
    await user.type(screen.getByLabelText('目的地输入'), 'A');
    // default 3 -> press minus 5x, should clamp at 1
    const minus = screen.getByLabelText('减少天数');
    for (let i = 0; i < 5; i += 1) await user.press(minus);
    await user.press(screen.getByLabelText('生成行程'));
    const arg = onSubmit.mock.calls[0][0] as ItineraryInputT;
    expect(arg.days).toBe(1);
  });
});
