/**
 * Platform-adaptive glass CHROME primitive (04-UI-SPEC Liquid-Glass table + 04-RESEARCH
 * Pattern 3). Order is strict:
 *   1) reduceTransparency  -> OpaqueChrome  (#FFFFFF @0.96 + hairline) — a11y always wins
 *   2) iOS && isLiquidGlassAvailable() -> GlassView (real Liquid Glass, iOS 26+)
 *   3) else -> BlurView (Android / web / iOS<26 — the cross-platform translucency)
 *
 * OpaqueChrome is the guaranteed floor: it never returns null and is what ships when blur
 * is unsupported or Reduce Transparency is on. Glass is for CHROME ONLY (tab bar, hero
 * ghost controls); content cards stay SOLID and the primary CTA stays SOLID coral.
 */

import { GlassView, isLiquidGlassAvailable } from 'expo-glass-effect';
import { BlurView } from 'expo-blur';
import type { ReactNode } from 'react';
import { Platform, StyleSheet, View } from 'react-native';
import type { StyleProp, ViewStyle } from 'react-native';

import { useReduceTransparency } from '@/hooks/useAccessibility';
import { chrome, color } from '@/theme/tokens';

// Stable testIDs so tests assert which branch rendered without snapshot brittleness.
export const GLASS_TEST_IDS = {
  opaque: 'glass-opaque',
  glass: 'glass-liquid',
  blur: 'glass-blur',
} as const;

export type GlassProps = {
  children?: ReactNode;
  style?: StyleProp<ViewStyle>;
  /** Blur intensity for the BlurView path (chrome only). */
  intensity?: number;
  /**
   * Override the Reduce-Transparency signal. When omitted, the live OS accessibility
   * setting is read. Tests pass this explicitly to drive each branch deterministically.
   */
  reduceTransparency?: boolean;
  testID?: string;
};

/**
 * The always-works opaque floor: a solid white surface at 0.96 opacity + hairline border.
 * Used directly for Reduce-Transparency and as the fallback wherever blur is unsupported.
 */
export function OpaqueChrome({
  children,
  style,
  testID,
}: {
  children?: ReactNode;
  style?: StyleProp<ViewStyle>;
  testID?: string;
}) {
  return (
    <View
      testID={testID ?? GLASS_TEST_IDS.opaque}
      style={[styles.opaque, style]}
    >
      {children}
    </View>
  );
}

export function Glass({
  children,
  style,
  intensity = 60,
  reduceTransparency,
  testID,
}: GlassProps) {
  const reduce = useReduceTransparency(reduceTransparency);

  // 1) a11y floor — opaque chrome, regardless of platform / glass availability
  if (reduce) {
    return (
      <OpaqueChrome style={style} testID={testID ?? GLASS_TEST_IDS.opaque}>
        {children}
      </OpaqueChrome>
    );
  }

  // 2) real Liquid Glass on iOS 26+
  if (Platform.OS === 'ios' && isLiquidGlassAvailable()) {
    return (
      <GlassView
        testID={testID ?? GLASS_TEST_IDS.glass}
        glassEffectStyle="regular"
        style={style}
      >
        {children}
      </GlassView>
    );
  }

  // 3) translucent blur everywhere else (Android / web / iOS<26)
  return (
    <BlurView
      testID={testID ?? GLASS_TEST_IDS.blur}
      intensity={intensity}
      tint="light"
      style={style}
    >
      {children}
    </BlurView>
  );
}

const styles = StyleSheet.create({
  opaque: {
    backgroundColor: chrome.opaqueSurface,
    opacity: chrome.opaqueOpacity,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: color.hairline,
  },
});
