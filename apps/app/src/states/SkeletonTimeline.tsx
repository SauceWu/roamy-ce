import { useEffect, useRef } from 'react';
import { Animated, StyleSheet, View } from 'react-native';

import { useReduceMotion } from '@/motion/reveal';
import { color, radius, spacing } from '@/theme/tokens';

// SkeletonTimeline (04-UI-SPEC States: Loading) — shimmer placeholder cards that MIRROR the
// real PlaceCard/TimelineRail geometry (left rail node + connector, body card with badge /
// title / sub / footer blocks). This is the load-bearing affordance for the 10–20s LLM call
// (04-RESEARCH Pitfall 6): a bare <ActivityIndicator> is explicitly forbidden as the primary
// loading UI. The shimmer is gated OFF under Reduce Motion -> static muted blocks.
export type SkeletonTimelineProps = {
  /** How many skeleton cards to render (mirrors a typical day's item count). */
  count?: number;
  /** Test/override hook to force-disable the shimmer animation. */
  reduceMotion?: boolean;
};

function useShimmer(disabled: boolean): Animated.Value {
  const value = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    if (disabled) {
      value.setValue(0);
      return;
    }
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(value, { toValue: 1, duration: 900, useNativeDriver: true }),
        Animated.timing(value, { toValue: 0, duration: 900, useNativeDriver: true }),
      ]),
    );
    loop.start();
    return () => loop.stop();
  }, [disabled, value]);
  return value;
}

function SkeletonBlock({
  shimmer,
  style,
}: {
  shimmer: Animated.Value;
  style?: object;
}) {
  // Under Reduce Motion `shimmer` is pinned to 0 -> a static muted block (opacity 0.5).
  const opacity = shimmer.interpolate({ inputRange: [0, 1], outputRange: [0.5, 0.9] });
  return <Animated.View style={[styles.block, style, { opacity }]} testID="skeleton-block" />;
}

function SkeletonCard({ shimmer, isLast }: { shimmer: Animated.Value; isLast: boolean }) {
  return (
    <View style={styles.row} testID="skeleton-card">
      {/* Left rail mirrors PlaceCard: time chip + node + connector */}
      <View style={styles.rail}>
        <SkeletonBlock shimmer={shimmer} style={styles.timeChip} />
        <SkeletonBlock shimmer={shimmer} style={styles.node} />
        {!isLast ? <View style={styles.connector} /> : null}
      </View>

      {/* Body card mirrors PlaceCard blocks */}
      <View style={styles.card}>
        <View style={styles.header}>
          <SkeletonBlock shimmer={shimmer} style={styles.badge} />
          <SkeletonBlock shimmer={shimmer} style={styles.price} />
        </View>
        <SkeletonBlock shimmer={shimmer} style={styles.title} />
        <SkeletonBlock shimmer={shimmer} style={styles.sub} />
        <View style={styles.footer}>
          <SkeletonBlock shimmer={shimmer} style={styles.duration} />
          <SkeletonBlock shimmer={shimmer} style={styles.action} />
        </View>
      </View>
    </View>
  );
}

export function SkeletonTimeline({ count = 3, reduceMotion }: SkeletonTimelineProps) {
  const liveReduce = useReduceMotion();
  const disabled = reduceMotion ?? liveReduce;
  const shimmer = useShimmer(disabled);
  const cards = Array.from({ length: Math.max(1, count) });

  return (
    <View
      style={styles.wrap}
      testID="skeleton-timeline"
      accessibilityRole="progressbar"
      accessibilityLabel="行程生成中"
    >
      {cards.map((_, index) => (
        <SkeletonCard key={index} shimmer={shimmer} isLast={index === cards.length - 1} />
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    paddingHorizontal: spacing.screenGutter,
    paddingTop: spacing.md,
  },
  block: {
    backgroundColor: color.hairline,
    borderRadius: spacing.xs,
  },
  row: {
    flexDirection: 'row',
    gap: spacing.md,
  },
  rail: {
    width: 52,
    alignItems: 'center',
  },
  timeChip: {
    width: 40,
    height: 12,
  },
  node: {
    width: 12,
    height: 12,
    borderRadius: 6,
    marginTop: spacing.xs,
  },
  connector: {
    flex: 1,
    width: 2,
    marginTop: spacing.xs,
    backgroundColor: color.hairline,
    opacity: 0.5,
  },
  card: {
    flex: 1,
    backgroundColor: color.surface,
    borderRadius: radius.card,
    padding: spacing.md,
    marginBottom: spacing.md,
    gap: spacing.sm,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  badge: {
    width: 72,
    height: 22,
    borderRadius: radius.field,
  },
  price: {
    width: 28,
    height: 14,
  },
  title: {
    width: '70%',
    height: 18,
  },
  sub: {
    width: '90%',
    height: 12,
  },
  footer: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: spacing.xs,
  },
  duration: {
    width: 40,
    height: 12,
  },
  action: {
    width: 64,
    height: 28,
    borderRadius: radius.field,
  },
});
