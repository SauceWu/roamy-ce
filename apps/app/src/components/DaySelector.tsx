import type { ItineraryDayT } from '@roamy/core';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

import { color, radius, spacing, type } from '@/theme/tokens';

// DaySelector (UI-SPEC): horizontal scroll pills — display numeral + label + item count.
// active = ink fill, coral numeral. Selecting a day surfaces that day's items in the timeline.
export type DaySelectorProps = {
  days: ItineraryDayT[];
  selectedIndex: number;
  onSelect: (index: number) => void;
};

export function DaySelector({ days, selectedIndex, onSelect }: DaySelectorProps) {
  return (
    <ScrollView
      horizontal
      showsHorizontalScrollIndicator={false}
      contentContainerStyle={styles.row}
    >
      {days.map((day, index) => {
        const isOn = index === selectedIndex;
        const count = day.items.length;
        return (
          <Pressable
            key={day.day}
            onPress={() => onSelect(index)}
            accessibilityRole="button"
            accessibilityState={{ selected: isOn }}
            accessibilityLabel={`第 ${day.day} 天，${count} 个地点`}
            style={[styles.pill, isOn ? styles.pillOn : styles.pillOff]}
          >
            <Text style={[styles.numeral, isOn ? styles.numeralOn : styles.numeralOff]}>
              {day.day}
            </Text>
            <View>
              <Text style={[styles.label, isOn ? styles.labelOn : styles.labelOff]}>
                Day {day.day}
              </Text>
              <Text style={[styles.count, isOn ? styles.countOn : styles.countOff]}>
                {count} 个地点
              </Text>
            </View>
          </Pressable>
        );
      })}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  row: {
    gap: spacing.sm,
    paddingHorizontal: spacing.screenGutter,
    paddingVertical: spacing.sm,
  },
  pill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    borderRadius: radius.field,
  },
  pillOff: {
    backgroundColor: color.surface,
  },
  pillOn: {
    backgroundColor: color.ink,
  },
  numeral: {
    ...type.display,
    fontSize: 22,
    lineHeight: 24,
  },
  numeralOn: {
    color: color.coral,
  },
  numeralOff: {
    color: color.ink,
  },
  label: {
    ...type.label,
  },
  labelOn: {
    color: '#FFFFFF',
  },
  labelOff: {
    color: color.ink2,
  },
  count: {
    ...type.meta,
    fontSize: 11,
  },
  countOn: {
    color: 'rgba(255,255,255,0.7)',
  },
  countOff: {
    color: color.muted,
  },
});
