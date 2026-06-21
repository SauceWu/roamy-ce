/**
 * Shared AccessibilityInfo hooks (04-UI-SPEC Accessibility).
 *
 * Both hooks follow the SAME pattern: read the live OS setting once, keep it in
 * sync via the matching accessibility change event, and accept an `override`
 * (tests / callers) that wins when provided. Written ONCE here so Glass chrome
 * (Reduce Transparency) and reveal motion (Reduce Motion) don't reimplement it.
 */

import { useEffect, useState } from 'react';
import { AccessibilityInfo } from 'react-native';
import type { AccessibilityChangeEventName } from 'react-native';

/**
 * Subscribe to a boolean AccessibilityInfo setting.
 *
 * @param read  one-shot async getter (e.g. `isReduceMotionEnabled`)
 * @param event change event name (e.g. `'reduceMotionChanged'`)
 * @param override caller/test override — wins over the live OS value when set
 */
function useAccessibilityFlag(
  read: (() => Promise<boolean>) | undefined,
  event: AccessibilityChangeEventName,
  override?: boolean,
): boolean {
  const [enabled, setEnabled] = useState(false);
  useEffect(() => {
    if (override !== undefined) return;
    let mounted = true;
    void read?.().then((v) => {
      if (mounted) setEnabled(Boolean(v));
    });
    const sub = AccessibilityInfo.addEventListener?.(event, (v: boolean) =>
      setEnabled(Boolean(v)),
    );
    return () => {
      mounted = false;
      sub?.remove?.();
    };
  }, [override]);
  return override ?? enabled;
}

/** Live Reduce-Transparency signal (Glass chrome a11y floor). */
export function useReduceTransparency(override?: boolean): boolean {
  return useAccessibilityFlag(
    AccessibilityInfo.isReduceTransparencyEnabled?.bind(AccessibilityInfo),
    'reduceTransparencyChanged',
    override,
  );
}

/** Live Reduce-Motion signal (reveal / motion). */
export function useReduceMotion(override?: boolean): boolean {
  return useAccessibilityFlag(
    AccessibilityInfo.isReduceMotionEnabled?.bind(AccessibilityInfo),
    'reduceMotionChanged',
    override,
  );
}
