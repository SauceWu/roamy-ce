import type { PaceT } from '@roamy/core';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { color, radius, spacing, type } from '@/theme/tokens';

// PaceSegmented (UI-SPEC): bg-soft track, active = white pill + shadow (3 options).
// Selects exactly one of relaxed / balanced / packed for ItineraryInput.pace.
const PACE_OPTIONS: { value: PaceT; label: string }[] = [
  { value: 'relaxed', label: '轻松' },
  { value: 'balanced', label: '适中' },
  { value: 'packed', label: '紧凑' },
];

export type PaceSegmentedProps = {
  value: PaceT;
  onChange: (next: PaceT) => void;
};

export function PaceSegmented({ value, onChange }: PaceSegmentedProps) {
  return (
    <View style={styles.track}>
      {PACE_OPTIONS.map((opt) => {
        const isOn = value === opt.value;
        return (
          <Pressable
            key={opt.value}
            onPress={() => onChange(opt.value)}
            accessibilityRole="button"
            accessibilityState={{ selected: isOn }}
            accessibilityLabel={`节奏 ${opt.label}`}
            style={[styles.segment, isOn && styles.segmentOn]}
          >
            <Text style={[styles.segmentText, isOn ? styles.segmentTextOn : styles.segmentTextOff]}>
              {opt.label}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  track: {
    flexDirection: 'row',
    backgroundColor: color.bg,
    borderRadius: radius.field,
    padding: spacing.xs,
    gap: spacing.xs,
  },
  segment: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: spacing.sm,
    borderRadius: radius.field - 3,
  },
  segmentOn: {
    backgroundColor: color.surface,
    shadowColor: color.ink,
    shadowOpacity: 0.1,
    shadowRadius: 6,
    shadowOffset: { width: 0, height: 2 },
    elevation: 2,
  },
  segmentText: {
    ...type.body,
    fontFamily: type.label.fontFamily,
    fontWeight: '700',
  },
  segmentTextOn: {
    color: color.ink,
  },
  segmentTextOff: {
    color: color.muted,
  },
});
