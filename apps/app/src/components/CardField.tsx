import type { ComponentType, ReactNode } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import type { LucideProps } from 'lucide-react-native';

import { color, radius, spacing, type } from '@/theme/tokens';

// CardField (UI-SPEC Components): white rounded-20 card, caps label, 40px rounded
// coral-soft icon tile + the field's value/control. Content cards stay SOLID (Glass is
// chrome only). The icon tile is decorative; the field's own controls carry a11y labels.
export type CardFieldProps = {
  label: string;
  Icon: ComponentType<LucideProps>;
  children: ReactNode;
};

export function CardField({ label, Icon, children }: CardFieldProps) {
  return (
    <View style={styles.card}>
      <View style={styles.iconTile}>
        <Icon size={20} color={color.coral} strokeWidth={2.2} />
      </View>
      <View style={styles.body}>
        <Text style={styles.label}>{label}</Text>
        <View style={styles.control}>{children}</View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    backgroundColor: color.surface,
    borderRadius: radius.card,
    padding: spacing.md,
    gap: spacing.md,
  },
  iconTile: {
    width: 40,
    height: 40,
    borderRadius: radius.icon,
    backgroundColor: color.coralSoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  body: {
    flex: 1,
    gap: spacing.sm,
  },
  label: {
    ...type.label,
    color: color.muted,
    textTransform: 'uppercase',
    letterSpacing: 0.6,
  },
  control: {
    width: '100%',
  },
});
