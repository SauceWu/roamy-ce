import { useEffect, useRef } from 'react';
import { Animated } from 'react-native';
import type { ViewStyle } from 'react-native';

import { useReduceMotion } from '@/hooks/useAccessibility';

// reveal.ts (04-UI-SPEC Motion + Accessibility) — one orchestrated page-load: a staggered
// `rise` (translateY + fade) across sections with 40–390ms delays. Under Reduce Motion the
// hook returns STATIC styles (no transform, full opacity, zero delay) so nothing animates.
//
// Reduce Motion is read live via the shared `useReduceMotion` hook
// (src/hooks/useAccessibility.ts), the same a11y pattern Glass chrome uses for
// Reduce Transparency. Re-exported here so existing `@/motion/reveal` importers
// keep working.

export { useReduceMotion } from '@/hooks/useAccessibility';

/** UI-SPEC stagger window: first section at 40ms, subsequent +50ms up to ~390ms. */
export const REVEAL_BASE_DELAY = 40;
export const REVEAL_STEP = 50;
export const REVEAL_MAX_DELAY = 390;
const RISE_DISTANCE = 16; // px translateY start offset
const RISE_DURATION = 420;

export function revealDelay(index: number): number {
  return Math.min(REVEAL_BASE_DELAY + index * REVEAL_STEP, REVEAL_MAX_DELAY);
}

export type RevealStyle = Pick<ViewStyle, 'opacity' | 'transform'>;

/**
 * Returns an animated `rise` style for the section at `index`.
 *
 * - Reduce Motion ON  -> a STATIC style: `{ opacity: 1 }` with NO transform (instant, no rise).
 * - Reduce Motion OFF -> fade-in + translateY(16->0) starting after `revealDelay(index)`.
 *
 * The returned object is spreadable into a style array on an Animated.View.
 */
export function useReveal(index: number, reduceMotion?: boolean): RevealStyle {
  const reduce = useReduceMotion(reduceMotion);
  // progress: 0 -> hidden/below, 1 -> shown/in-place
  const progress = useRef(new Animated.Value(reduce ? 1 : 0)).current;

  useEffect(() => {
    if (reduce) {
      // Static: no transform, fully visible, no animation scheduled.
      progress.setValue(1);
      return;
    }
    progress.setValue(0);
    const anim = Animated.timing(progress, {
      toValue: 1,
      duration: RISE_DURATION,
      delay: revealDelay(index),
      useNativeDriver: true,
    });
    anim.start();
    return () => anim.stop();
  }, [reduce, index, progress]);

  if (reduce) {
    // No `transform` key at all when Reduce Motion is on (static styles).
    return { opacity: 1 };
  }

  return {
    opacity: progress,
    transform: [
      {
        translateY: progress.interpolate({
          inputRange: [0, 1],
          outputRange: [RISE_DISTANCE, 0],
        }),
      },
    ],
  } as RevealStyle;
}
