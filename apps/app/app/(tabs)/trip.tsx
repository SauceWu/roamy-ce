import { router } from 'expo-router';

import { ResultScreen } from '@/components/ResultScreen';
import { useItinerary } from '@/hooks/ItineraryProvider';
import { useItinerarySave } from '@/hooks/useItinerarySave';

// 行程 — the result/timeline route. Hands the shared itinerary query straight to ResultScreen,
// which owns the status switch and renders the DESIGNED states (LoadingHero + SkeletonTimeline,
// ErrorState + 重试, EmptyState, or the timeline).
//
// The success view now carries a SAVE button: useItinerarySave gates it — anonymous → /login
// (login gate, never a silent 401, success criterion 3); authed → saveItinerary then "已保存".
export default function TripScreen() {
  const query = useItinerary();
  // Pass the live itinerary identity so saveState resets to 'idle' when a NEW trip is generated
  // — the tab is kept alive by Expo Router, so a fresh trip must not inherit "已保存" (NT-02).
  const { save, saveState } = useItinerarySave(query.data);

  return (
    <ResultScreen
      query={query}
      onBack={() => router.navigate('/(tabs)')}
      onPlan={() => router.navigate('/(tabs)')}
      onSave={save}
      saveState={saveState}
    />
  );
}
