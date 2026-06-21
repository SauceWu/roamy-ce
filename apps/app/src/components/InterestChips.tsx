import { Pressable, StyleSheet, Text, View } from 'react-native';

import { color, radius, spacing, type } from '@/theme/tokens';

// InterestChips (UI-SPEC): rounded-13 pills, multi-select.
//   unselected = bg-soft; selected = solid coral + shadow.
// Emits a string[] of selected interests for ItineraryInput.interests.
export type InterestChipsProps = {
  options: readonly string[];
  selected: readonly string[];
  onToggle: (value: string) => void;
};

export function InterestChips({ options, selected, onToggle }: InterestChipsProps) {
  return (
    <View style={styles.wrap}>
      {options.map((opt) => {
        const isOn = selected.includes(opt);
        return (
          <Pressable
            key={opt}
            onPress={() => onToggle(opt)}
            accessibilityRole="button"
            accessibilityState={{ selected: isOn }}
            accessibilityLabel={`兴趣 ${opt}`}
            style={({ pressed }) => [
              styles.chip,
              isOn ? styles.chipOn : styles.chipOff,
              pressed && styles.chipPressed,
            ]}
          >
            <Text style={[styles.chipText, isOn ? styles.chipTextOn : styles.chipTextOff]}>{opt}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.sm,
  },
  chip: {
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    borderRadius: radius.field,
  },
  chipOff: {
    backgroundColor: color.bg,
  },
  chipOn: {
    backgroundColor: color.coral,
    shadowColor: color.coral,
    shadowOpacity: 0.3,
    shadowRadius: 8,
    shadowOffset: { width: 0, height: 3 },
    elevation: 3,
  },
  chipPressed: {
    opacity: 0.85,
  },
  chipText: {
    ...type.body,
    fontFamily: type.label.fontFamily,
    fontWeight: '700',
  },
  chipTextOff: {
    color: color.ink2,
  },
  chipTextOn: {
    color: '#FFFFFF',
  },
});
