import { CloudOff } from 'lucide-react-native';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { STATE_COPY } from '@/states/copy';
import { color, radius, spacing, type } from '@/theme/tokens';

// ErrorState (04-UI-SPEC States: Error) — a neutral illustration tile (Lucide CloudOff) +
// "生成没成功" + the EXACT reassuring body + an ink "↻ 重试" button that calls onRetry.
//
// SECURITY (threat T-04-10, Information Disclosure): this renders ONLY the fixed reassuring
// copy from STATE_COPY — it NEVER displays the raw ApiError detail / server body, so internal
// error specifics never leak to the UI. onRetry re-invokes the original request via the hook.
export type ErrorStateProps = {
  /** Re-invokes the failed request (wired to useItineraryQuery.retry). */
  onRetry?: () => void;
};

export function ErrorState({ onRetry }: ErrorStateProps) {
  return (
    <View style={styles.wrap} testID="error-state">
      <View style={styles.tile}>
        <CloudOff size={48} color={color.muted} strokeWidth={2} />
      </View>

      <Text style={styles.heading} allowFontScaling>
        {STATE_COPY.errorHeading}
      </Text>
      <Text style={styles.body} allowFontScaling>
        {STATE_COPY.errorBody}
      </Text>

      <Pressable
        onPress={onRetry}
        accessibilityRole="button"
        accessibilityLabel={STATE_COPY.retry}
        style={({ pressed }) => [styles.retry, pressed && styles.retryPressed]}
      >
        <Text style={styles.retryText}>{STATE_COPY.retry}</Text>
      </Pressable>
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
    backgroundColor: color.hairline,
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
  retry: {
    marginTop: spacing.sm,
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.md,
    borderRadius: radius.tab + 1,
    backgroundColor: color.ink,
  },
  retryPressed: {
    backgroundColor: color.ink2,
  },
  retryText: {
    ...type.cardTitle,
    color: color.surface,
  },
});
