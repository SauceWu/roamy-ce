import { Minus, Plus } from 'lucide-react-native';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { color, radius, spacing, type } from '@/theme/tokens';

// Stepper (UI-SPEC): display numeral + unit; two 40px rounded square −/+ buttons.
// Clamps to `min` (default 1) so days stays a positive integer for ItineraryInput.
export type StepperProps = {
  value: number;
  onChange: (next: number) => void;
  min?: number;
  max?: number;
  unit?: string;
  label?: string;
};

export function Stepper({
  value,
  onChange,
  min = 1,
  max = 30,
  unit = '天',
  label = '天数',
}: StepperProps) {
  const dec = () => onChange(Math.max(min, value - 1));
  const inc = () => onChange(Math.min(max, value + 1));
  const atMin = value <= min;
  const atMax = value >= max;

  return (
    <View style={styles.row}>
      <Pressable
        onPress={dec}
        disabled={atMin}
        accessibilityRole="button"
        accessibilityLabel={`减少${label}`}
        style={({ pressed }) => [styles.btn, pressed && !atMin && styles.btnPressed, atMin && styles.btnDisabled]}
      >
        <Minus size={20} color={atMin ? color.muted : color.ink} strokeWidth={2.6} />
      </Pressable>

      <View style={styles.valueWrap}>
        <Text style={styles.numeral}>{value}</Text>
        <Text style={styles.unit}>{unit}</Text>
      </View>

      <Pressable
        onPress={inc}
        disabled={atMax}
        accessibilityRole="button"
        accessibilityLabel={`增加${label}`}
        style={({ pressed }) => [styles.btn, pressed && !atMax && styles.btnPressed, atMax && styles.btnDisabled]}
      >
        <Plus size={20} color={atMax ? color.muted : color.ink} strokeWidth={2.6} />
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  btn: {
    width: 40,
    height: 40,
    borderRadius: radius.field,
    backgroundColor: color.bg,
    alignItems: 'center',
    justifyContent: 'center',
  },
  btnPressed: {
    backgroundColor: color.ink,
  },
  btnDisabled: {
    opacity: 0.5,
  },
  valueWrap: {
    flexDirection: 'row',
    alignItems: 'baseline',
    gap: spacing.xs,
  },
  numeral: {
    ...type.display,
    color: color.ink,
  },
  unit: {
    ...type.meta,
    color: color.muted,
  },
});
