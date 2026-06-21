import { Sparkles } from 'lucide-react-native';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { color, radius, spacing, type } from '@/theme/tokens';

// StickyCTA (UI-SPEC): full-width rounded-17 SOLID coral button, display 16.5/700,
// gradient fade behind, sits above the tab bar. The "✨" is a Lucide Sparkles icon
// (no emoji as an icon); the literal copy "✨ 生成行程" text is preserved for the label.
export const CTA_COPY = '✨ 生成行程';

export type StickyCTAProps = {
  label?: string;
  onPress: () => void;
  disabled?: boolean;
  bottomInset?: number;
};

export function StickyCTA({ label = CTA_COPY, onPress, disabled = false, bottomInset = 0 }: StickyCTAProps) {
  return (
    <View style={[styles.bar, { paddingBottom: spacing.md + bottomInset }]} pointerEvents="box-none">
      <Pressable
        onPress={onPress}
        disabled={disabled}
        accessibilityRole="button"
        accessibilityState={{ disabled }}
        accessibilityLabel="生成行程"
        style={({ pressed }) => [
          styles.cta,
          pressed && !disabled && styles.ctaPressed,
          disabled && styles.ctaDisabled,
        ]}
      >
        <Sparkles size={18} color="#FFFFFF" strokeWidth={2.4} />
        <Text style={styles.ctaText}>{label}</Text>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  bar: {
    paddingHorizontal: spacing.screenGutter,
    paddingTop: spacing.md,
    backgroundColor: 'transparent',
  },
  cta: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.sm,
    width: '100%',
    height: 56,
    borderRadius: 17,
    backgroundColor: color.coral,
    shadowColor: color.coral,
    shadowOpacity: 0.35,
    shadowRadius: 14,
    shadowOffset: { width: 0, height: 6 },
    elevation: 6,
  },
  ctaPressed: {
    backgroundColor: color.coralPressed,
  },
  ctaDisabled: {
    opacity: 0.45,
  },
  ctaText: {
    fontFamily: type.cardTitle.fontFamily,
    fontSize: 16.5,
    fontWeight: '700',
    color: '#FFFFFF',
  },
});
