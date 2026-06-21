import type { ItineraryInputT } from '@roamy/core';
import { router } from 'expo-router';

import { FormScreen } from '@/components/FormScreen';
import { useItinerary } from '@/hooks/ItineraryProvider';

// 规划 — the planner/form route. Submit delegates ENTIRELY to @roamy/api-client via the
// shared useItinerary().run (no app-local network, MOB-02), then navigates to the 行程
// result route where ResultScreen reads the same shared query state.
export default function PlanScreen() {
  const { run } = useItinerary();

  const handleSubmit = (input: ItineraryInputT) => {
    run(input);
    router.navigate('/(tabs)/trip');
  };

  return <FormScreen onSubmit={handleSubmit} />;
}
