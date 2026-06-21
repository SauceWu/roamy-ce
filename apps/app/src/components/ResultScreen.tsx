import { groupByDay } from '@roamy/api-client';
import type { ItineraryItemT, ItineraryT } from '@roamy/core';
import { BookmarkCheck, BookmarkPlus } from 'lucide-react-native';
import { useMemo, useState } from 'react';
import { Animated, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { DaySelector } from '@/components/DaySelector';
import { Hero } from '@/components/Hero';
import { TimelineRail } from '@/components/TimelineRail';
import type { SaveState } from '@/hooks/useItinerarySave';
import type { ItineraryQuery } from '@/hooks/useItineraryQuery';
import { useReveal } from '@/motion/reveal';
import { EmptyState } from '@/states/EmptyState';
import { ErrorState } from '@/states/ErrorState';
import { LoadingHero } from '@/states/LoadingHero';
import { SkeletonTimeline } from '@/states/SkeletonTimeline';
import { color, radius, spacing, type } from '@/theme/tokens';

// ResultScreen (04-UI-SPEC) — switches on the useItineraryQuery status and renders the
// DESIGNED states (no bare spinner, no raw error), replacing the Plan-03 temporary inline
// stand-ins:
//   loading -> LoadingHero + SkeletonTimeline (shimmer)
//   error   -> ErrorState (onRetry = query.retry)   [fixed copy only — no raw error leak]
//   success (days) -> Hero + DaySelector + timeline, revealed with the staggered rise
//   idle / empty   -> EmptyState (CTA -> 规划 form via onPlan)
//
// Accepts EITHER a `query` (the live hook state) OR a direct `itinerary` (for fixture-driven
// tests / embedding a known result). ONE component tree renders on web + native.
export type ResultScreenProps = {
  /** Live query state from useItineraryQuery (drives the status switch). */
  query?: ItineraryQuery;
  /** Direct success render (fixtures/tests) — equivalent to a successful query. */
  itinerary?: ItineraryT;
  onBack?: () => void;
  onShare?: () => void;
  onDetails?: (item: ItineraryItemT) => void;
  /** Routes the EmptyState CTA to the 规划 form. */
  onPlan?: () => void;
  /**
   * Save action for the success view's save button. When provided, a save button renders
   * (success state only). The login-gate / saveItinerary decision lives in the caller's
   * useItinerarySave hook — ResultScreen just invokes it with the rendered itinerary.
   */
  onSave?: (itinerary: ItineraryT) => void;
  /** Drives the save button label/icon: idle → "保存到收藏", saving → "保存中…", saved → "已保存". */
  saveState?: SaveState;
};

const SAVE_COPY: Record<SaveState, string> = {
  idle: '保存到收藏',
  saving: '保存中…',
  saved: '已保存',
  error: '保存失败，重试',
};

function SaveButton({
  itinerary,
  onSave,
  saveState,
}: {
  itinerary: ItineraryT;
  onSave: (itinerary: ItineraryT) => void;
  saveState: SaveState;
}) {
  const saved = saveState === 'saved';
  const Icon = saved ? BookmarkCheck : BookmarkPlus;
  return (
    <Pressable
      onPress={() => onSave(itinerary)}
      disabled={saveState === 'saving' || saved}
      accessibilityRole="button"
      accessibilityLabel={SAVE_COPY[saveState]}
      style={({ pressed }) => [styles.saveBtn, saved && styles.saveBtnSaved, pressed && !saved && styles.saveBtnPressed]}
    >
      <Icon size={18} color={saved ? color.sage : '#FFFFFF'} strokeWidth={2.4} />
      <Text style={[styles.saveText, saved && styles.saveTextSaved]}>{SAVE_COPY[saveState]}</Text>
    </Pressable>
  );
}

function ItineraryView({
  itinerary,
  onBack,
  onShare,
  onDetails,
  onSave,
  saveState = 'idle',
}: {
  itinerary: ItineraryT;
  onBack?: () => void;
  onShare?: () => void;
  onDetails?: (item: ItineraryItemT) => void;
  onSave?: (itinerary: ItineraryT) => void;
  saveState?: SaveState;
}) {
  const insets = useSafeAreaInsets();
  const days = useMemo(() => groupByDay(itinerary), [itinerary]);
  const [selected, setSelected] = useState(0);

  // Orchestrated staggered reveal of the three result sections (disabled under Reduce Motion).
  const heroReveal = useReveal(0);
  const selectorReveal = useReveal(1);
  const timelineReveal = useReveal(2);

  const dayIndex = Math.min(selected, Math.max(0, days.length - 1));
  const currentDay = days[dayIndex];
  const placesCount = currentDay?.items.length ?? 0;

  return (
    <View style={styles.screen}>
      <ScrollView
        showsVerticalScrollIndicator={false}
        contentContainerStyle={{ paddingBottom: insets.bottom + 96 }}
        stickyHeaderIndices={[1]}
      >
        <Animated.View style={heroReveal}>
          <Hero
            itinerary={itinerary}
            dayIndex={dayIndex}
            dayCount={days.length}
            placesCount={placesCount}
            onBack={onBack}
            onShare={onShare}
          />
        </Animated.View>

        <Animated.View style={[styles.selectorBar, selectorReveal]}>
          <DaySelector days={days} selectedIndex={dayIndex} onSelect={setSelected} />
        </Animated.View>

        {currentDay ? (
          <Animated.View style={timelineReveal}>
            <TimelineRail day={currentDay} destination={itinerary.destination} onDetails={onDetails} />
          </Animated.View>
        ) : null}

        {onSave ? (
          <View style={styles.saveBar}>
            <SaveButton itinerary={itinerary} onSave={onSave} saveState={saveState} />
          </View>
        ) : null}
      </ScrollView>
    </View>
  );
}

export function ResultScreen({
  query,
  itinerary,
  onBack,
  onShare,
  onDetails,
  onPlan,
  onSave,
  saveState,
}: ResultScreenProps) {
  // Direct itinerary prop (fixtures/tests) is treated as a successful result.
  const status = itinerary ? 'success' : (query?.status ?? 'idle');
  const data = itinerary ?? query?.data;

  if (status === 'loading') {
    return (
      <View style={styles.screen}>
        <ScrollView showsVerticalScrollIndicator={false}>
          <LoadingHero />
          <SkeletonTimeline count={3} />
        </ScrollView>
      </View>
    );
  }

  if (status === 'error') {
    return <ErrorState onRetry={query?.retry} />;
  }

  if (status === 'success' && data && data.days.length > 0) {
    return (
      <ItineraryView
        itinerary={data}
        onBack={onBack}
        onShare={onShare}
        onDetails={onDetails}
        onSave={onSave}
        saveState={saveState}
      />
    );
  }

  // idle / empty (no input yet, or an empty result) -> designed EmptyState
  return <EmptyState onPlan={onPlan} />;
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: color.bg,
  },
  selectorBar: {
    backgroundColor: color.bg,
    paddingTop: spacing.xs,
  },
  saveBar: {
    paddingHorizontal: spacing.screenGutter,
    paddingTop: spacing.sm,
  },
  saveBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.sm,
    height: 52,
    borderRadius: radius.tab + 1,
    backgroundColor: color.coral,
  },
  saveBtnPressed: {
    backgroundColor: color.coralPressed,
  },
  saveBtnSaved: {
    backgroundColor: color.surface,
    borderWidth: 1.5,
    borderColor: color.sage,
  },
  saveText: {
    ...type.cardTitle,
    color: '#FFFFFF',
  },
  saveTextSaved: {
    color: color.sage,
  },
});
