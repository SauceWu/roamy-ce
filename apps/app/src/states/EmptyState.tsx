import { MapPinned } from 'lucide-react-native';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { STATE_COPY } from '@/states/copy';
import { color, radius, spacing, type } from '@/theme/tokens';

// EmptyState (04-UI-SPEC States: Empty) — first-run / no-itinerary screen: a 116px coral-soft
// rounded illustration tile (Lucide MapPinned) + heading "还没有行程" + the exact empty body +
// a CTA that routes to the 规划 form. Copy is sourced verbatim from STATE_COPY (anti-drift).
export type EmptyStateProps = {
  /** Routes to the 规划 form (wired by the screen, e.g. router.navigate('/(tabs)')). */
  onPlan?: () => void;
};

export function EmptyState({ onPlan }: EmptyStateProps) {
  return (
    <View style={styles.wrap} testID="empty-state">
      <View style={styles.tile}>
        <MapPinned size={48} color={color.coral} strokeWidth={2} />
      </View>

      <Text style={styles.heading} allowFontScaling>
        {STATE_COPY.emptyHeading}
      </Text>
      <Text style={styles.body} allowFontScaling>
        {STATE_COPY.emptyBody}
      </Text>

      {onPlan ? (
        <Pressable
          onPress={onPlan}
          accessibilityRole="button"
          accessibilityLabel={STATE_COPY.emptyCta}
          style={({ pressed }) => [styles.cta, pressed && styles.ctaPressed]}
        >
          <Text style={styles.ctaText}>{STATE_COPY.emptyCta}</Text>
        </Pressable>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    flex: 1,
    backgroundColor: color.bg,
    alignItems: 'center',
    justifyContent: 'center',
    padding: spacing.screenGutter,
    gap: spacing.md,
  },
  tile: {
    width: 116,
    height: 116,
    borderRadius: radius.card + spacing.md,
    backgroundColor: color.coralSoft,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: spacing.sm,
  },
  heading: {
    ...type.h2,
    color: color.ink,
    textAlign: 'center',
  },
  body: {
    ...type.body,
    color: color.ink2,
    textAlign: 'center',
    maxWidth: 300,
  },
  cta: {
    marginTop: spacing.sm,
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.md,
    borderRadius: radius.tab + 1,
    backgroundColor: color.coral,
  },
  ctaPressed: {
    backgroundColor: color.coralPressed,
  },
  ctaText: {
    ...type.cardTitle,
    color: color.surface,
  },
});
