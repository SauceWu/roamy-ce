import type { ItineraryT } from '@roamy/core';
import { ArrowLeft, Share2 } from 'lucide-react-native';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Glass } from '@/chrome/Glass';
import { color, radius, spacing, type } from '@/theme/tokens';

// Hero (UI-SPEC): full-bleed banner with bottom scrim, H2 title, meta row
// (places count · Day x/n), and Glass ghost back/share controls. Photos are deferred
// to polish (Plan 04); v1 uses a warm coral-tinted banner so the layout is real now.
export type HeroProps = {
  itinerary: ItineraryT;
  dayIndex: number;
  dayCount: number;
  placesCount: number;
  onBack?: () => void;
  onShare?: () => void;
};

function GhostControl({
  Icon,
  label,
  onPress,
}: {
  Icon: typeof ArrowLeft;
  label: string;
  onPress?: () => void;
}) {
  return (
    <Pressable onPress={onPress} accessibilityRole="button" accessibilityLabel={label}>
      <Glass style={styles.ghost}>
        <Icon size={18} color={color.ink} strokeWidth={2.2} />
      </Glass>
    </Pressable>
  );
}

export function Hero({ itinerary, dayIndex, dayCount, placesCount, onBack, onShare }: HeroProps) {
  const insets = useSafeAreaInsets();
  const title = itinerary.title ?? itinerary.destination;

  return (
    <View style={[styles.hero, { paddingTop: insets.top + spacing.md }]}>
      <View style={styles.controls}>
        <GhostControl Icon={ArrowLeft} label="返回" onPress={onBack} />
        <GhostControl Icon={Share2} label="分享行程" onPress={onShare} />
      </View>

      <View style={styles.scrim}>
        <Text style={styles.title} allowFontScaling numberOfLines={2}>
          {title}
        </Text>
        <Text style={styles.meta} allowFontScaling>
          {placesCount} 个地点 · Day {dayIndex + 1}/{dayCount}
        </Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  hero: {
    backgroundColor: color.coral,
    paddingHorizontal: spacing.screenGutter,
    paddingBottom: spacing.lg,
    borderBottomLeftRadius: radius.card + 8,
    borderBottomRightRadius: radius.card + 8,
    minHeight: 200,
    justifyContent: 'space-between',
  },
  controls: {
    flexDirection: 'row',
    justifyContent: 'space-between',
  },
  ghost: {
    width: 40,
    height: 40,
    borderRadius: 20,
    overflow: 'hidden',
    alignItems: 'center',
    justifyContent: 'center',
  },
  scrim: {
    marginTop: spacing.xl,
    gap: spacing.xs,
  },
  title: {
    ...type.h2,
    color: '#FFFFFF',
  },
  meta: {
    ...type.meta,
    color: 'rgba(255,255,255,0.9)',
    fontWeight: '700',
  },
});
