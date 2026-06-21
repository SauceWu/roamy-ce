import { Compass } from 'lucide-react-native';
import { useEffect, useRef } from 'react';
import { Animated, Easing, StyleSheet, Text, View } from 'react-native';

import { useReduceMotion } from '@/motion/reveal';
import { STATE_COPY } from '@/states/copy';
import { color, radius, spacing, type } from '@/theme/tokens';

// LoadingHero (04-UI-SPEC States: Loading) — the dark-glow hero banner + an "AI 正在排程"
// pulse card carrying a spinning Compass (Lucide) and the EXACT loading copy line. This is
// the designed loading affordance that replaces the Plan-03 bare <ActivityIndicator>.
// The compass spin is disabled under Reduce Motion (static icon).
export type LoadingHeroProps = {
  /** Test/override hook to force-disable the spin animation. */
  reduceMotion?: boolean;
};

const AnimatedCompass = Animated.createAnimatedComponent(Compass);

export function LoadingHero({ reduceMotion }: LoadingHeroProps) {
  const liveReduce = useReduceMotion();
  const disabled = reduceMotion ?? liveReduce;
  const spin = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    if (disabled) {
      spin.setValue(0);
      return;
    }
    const loop = Animated.loop(
      Animated.timing(spin, {
        toValue: 1,
        duration: 2400,
        easing: Easing.linear,
        useNativeDriver: true,
      }),
    );
    loop.start();
    return () => loop.stop();
  }, [disabled, spin]);

  const rotate = spin.interpolate({ inputRange: [0, 1], outputRange: ['0deg', '360deg'] });

  return (
    <View style={styles.wrap} testID="loading-hero">
      {/* Dark-glow hero band */}
      <View style={styles.hero}>
        <View style={styles.glow} />
      </View>

      {/* "AI 正在排程" pulse card with the spinning compass + exact copy */}
      <View style={styles.pulseCard} accessibilityRole="progressbar" accessibilityLabel="AI 正在排程">
        <View style={styles.iconTile}>
          <AnimatedCompass
            size={22}
            color={color.coral}
            strokeWidth={2.4}
            style={{ transform: [{ rotate }] }}
          />
        </View>
        <Text style={styles.copy} allowFontScaling>
          {STATE_COPY.loading}
        </Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    backgroundColor: color.bg,
  },
  hero: {
    minHeight: 160,
    backgroundColor: color.ink,
    borderBottomLeftRadius: radius.card + 8,
    borderBottomRightRadius: radius.card + 8,
    overflow: 'hidden',
    justifyContent: 'center',
    alignItems: 'center',
  },
  // soft coral "glow" disc behind the dark hero — gives the dark-glow look
  glow: {
    width: 220,
    height: 220,
    borderRadius: 110,
    backgroundColor: color.coral,
    opacity: 0.22,
  },
  pulseCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    marginHorizontal: spacing.screenGutter,
    marginTop: -spacing.lg,
    padding: spacing.md,
    borderRadius: radius.card,
    backgroundColor: color.surface,
    shadowColor: color.ink,
    shadowOpacity: 0.08,
    shadowRadius: 16,
    shadowOffset: { width: 0, height: 6 },
    elevation: 3,
  },
  iconTile: {
    width: 40,
    height: 40,
    borderRadius: radius.icon,
    backgroundColor: color.coralSoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  copy: {
    ...type.body,
    color: color.ink2,
    flex: 1,
  },
});
