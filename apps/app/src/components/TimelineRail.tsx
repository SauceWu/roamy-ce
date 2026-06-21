import { mapsDayDeeplink } from '@roamy/api-client';
import type { ItineraryDayT, ItineraryItemT } from '@roamy/core';
import * as Linking from 'expo-linking';
import { Navigation } from 'lucide-react-native';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { PlaceCard } from '@/components/PlaceCard';
import { color, radius, spacing, type } from '@/theme/tokens';

// TimelineRail (UI-SPEC): the selected day's items rendered as a vertical timeline of
// PlaceCards (each with its own left rail node). Renders the day's optional area/summary
// header above the cards. Same component tree on web + native (no platform-only path).
//
// The day-level「在地图打开」affordance builds its URL from the shared
// @roamy/api-client `mapsDayDeeplink(day, destination)` (NOT reassembled in the shell);
// the shell only opens it via expo-linking. null (no usable place name) -> hidden
// (graceful degrade, never a bad link / empty openURL). `destination` is passed in by
// ResultScreen's ItineraryView (itinerary.destination) so this stays a pure component.
export type TimelineRailProps = {
  day: ItineraryDayT;
  destination: string;
  onDetails?: (item: ItineraryItemT) => void;
};

export function TimelineRail({ day, destination, onDetails }: TimelineRailProps) {
  const dayLink = mapsDayDeeplink(day, destination);

  const openDayMaps = () => {
    if (dayLink) void Linking.openURL(dayLink);
  };

  return (
    <View style={styles.wrap}>
      {day.area || day.summary || dayLink ? (
        <View style={styles.dayHeader}>
          {day.area ? (
            <Text style={styles.area} allowFontScaling>
              {day.area}
            </Text>
          ) : null}
          {day.summary ? (
            <Text style={styles.summary} allowFontScaling>
              {day.summary}
            </Text>
          ) : null}
          {dayLink ? (
            <Pressable
              onPress={openDayMaps}
              accessibilityRole="button"
              accessibilityLabel={`在地图打开第 ${day.day} 天`}
              style={({ pressed }) => [styles.dayMapBtn, pressed && styles.dayMapBtnPressed]}
            >
              <Navigation size={14} color={color.coral} strokeWidth={2.4} />
              <Text style={styles.dayMapText}>在地图打开</Text>
            </Pressable>
          ) : null}
        </View>
      ) : null}

      {day.items.map((item, index) => (
        <PlaceCard
          key={`${item.time}-${item.title}-${index}`}
          item={item}
          isLast={index === day.items.length - 1}
          onDetails={onDetails}
        />
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    paddingHorizontal: spacing.screenGutter,
    paddingTop: spacing.md,
  },
  dayHeader: {
    marginBottom: spacing.md,
    gap: spacing.xs,
  },
  area: {
    ...type.cardTitle,
    color: color.ink,
  },
  summary: {
    ...type.body,
    color: color.ink2,
  },
  // Small, restrained 本日「在地图打开」pill — reuses the PlaceCard 导航 visual
  // (coralSoft fill + coral text + Navigation icon), no new visual language.
  dayMapBtn: {
    alignSelf: 'flex-start',
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
    marginTop: spacing.xs,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    borderRadius: radius.field,
    backgroundColor: color.coralSoft,
  },
  dayMapBtnPressed: {
    opacity: 0.8,
  },
  dayMapText: {
    ...type.label,
    color: color.coral,
  },
});
