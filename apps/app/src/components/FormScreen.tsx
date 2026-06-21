import type { ItineraryInputT, PaceT } from '@roamy/core';
import { CalendarDays, Gauge, Heart, MapPin } from 'lucide-react-native';
import { useState } from 'react';
import { Platform, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import type { TextStyle } from 'react-native';

// RNW renders TextInput as an <input> with the browser's default blue focus
// outline. `outlineStyle` is a web-only style prop (absent from RN's TextStyle
// types, present in react-native-web) — applied only on web, ignored on native.
const webNoOutline =
  Platform.OS === 'web' ? ({ outlineStyle: 'none' } as unknown as TextStyle) : null;
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { CardField } from '@/components/CardField';
import { InterestChips } from '@/components/InterestChips';
import { PaceSegmented } from '@/components/PaceSegmented';
import { Stepper } from '@/components/Stepper';
import { StickyCTA } from '@/components/StickyCTA';
import { color, spacing, type } from '@/theme/tokens';

// Form title + interest catalogue (UI-SPEC Copywriting Contract). The form maps 1:1 to
// ItineraryInput; it does NOT call the network — submit hands the built input to the parent
// (the api-client hook is wired in Task 2).
export const FORM_TITLE = '想去哪，玩几天？';

export const INTEREST_OPTIONS = ['美食', '历史', '自然', '购物', '夜生活', '艺术', '亲子', '小众'] as const;

export type FormState = {
  destination: string;
  days: number;
  interests: string[];
  pace: PaceT;
};

export const DEFAULT_FORM_STATE: FormState = {
  destination: '',
  days: 3,
  interests: [],
  pace: 'balanced',
};

/**
 * Pure builder: form state -> a valid ItineraryInputT.
 * destination is trimmed; days is clamped to a positive integer (>= 1).
 */
export function buildInput(state: FormState): ItineraryInputT {
  return {
    destination: state.destination.trim(),
    days: Math.max(1, Math.trunc(state.days)),
    interests: [...state.interests],
    pace: state.pace,
  };
}

export type FormScreenProps = {
  onSubmit: (input: ItineraryInputT) => void;
  initialState?: FormState;
};

export function FormScreen({ onSubmit, initialState = DEFAULT_FORM_STATE }: FormScreenProps) {
  const insets = useSafeAreaInsets();
  const [state, setState] = useState<FormState>(initialState);

  const toggleInterest = (value: string) =>
    setState((s) => ({
      ...s,
      interests: s.interests.includes(value)
        ? s.interests.filter((i) => i !== value)
        : [...s.interests, value],
    }));

  const canSubmit = state.destination.trim().length > 0;

  const handleSubmit = () => {
    if (!canSubmit) return;
    onSubmit(buildInput(state));
  };

  return (
    <View style={styles.screen}>
      <ScrollView
        contentContainerStyle={styles.scrollContent}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
      >
        <Text style={styles.title} allowFontScaling>
          {FORM_TITLE}
        </Text>

        <CardField label="目的地" Icon={MapPin}>
          <TextInput
            value={state.destination}
            onChangeText={(destination) => setState((s) => ({ ...s, destination }))}
            placeholder="例如 东京 / 京都"
            placeholderTextColor={color.muted}
            accessibilityLabel="目的地输入"
            allowFontScaling
            style={[styles.input, webNoOutline]}
          />
        </CardField>

        <CardField label="天数" Icon={CalendarDays}>
          <Stepper value={state.days} onChange={(days) => setState((s) => ({ ...s, days }))} />
        </CardField>

        <CardField label="兴趣" Icon={Heart}>
          <InterestChips
            options={INTEREST_OPTIONS}
            selected={state.interests}
            onToggle={toggleInterest}
          />
        </CardField>

        <CardField label="节奏" Icon={Gauge}>
          <PaceSegmented value={state.pace} onChange={(pace) => setState((s) => ({ ...s, pace }))} />
        </CardField>
      </ScrollView>

      <StickyCTA onPress={handleSubmit} disabled={!canSubmit} bottomInset={insets.bottom + 64} />
    </View>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: color.bg,
  },
  scrollContent: {
    paddingHorizontal: spacing.screenGutter,
    paddingTop: spacing.lg,
    paddingBottom: spacing.xl,
    gap: spacing.md,
  },
  title: {
    ...type.display,
    color: color.ink,
    marginBottom: spacing.sm,
  },
  input: {
    ...type.cardTitle,
    color: color.ink,
    padding: 0,
  },
});
