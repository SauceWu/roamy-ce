import { createContext, useContext } from 'react';
import type { ReactNode } from 'react';

import { useItineraryQuery } from '@/hooks/useItineraryQuery';
import type { ItineraryQuery } from '@/hooks/useItineraryQuery';

// Lifts the single useItineraryQuery instance above the tab navigator so the 规划 form
// (which calls run()) and the 行程 result screen (which reads status/data/error) share ONE
// query state across routes. The network still lives only in api-client via the hook.
const ItineraryContext = createContext<ItineraryQuery | null>(null);

export function ItineraryProvider({ children }: { children: ReactNode }) {
  const query = useItineraryQuery();
  return <ItineraryContext.Provider value={query}>{children}</ItineraryContext.Provider>;
}

export function useItinerary(): ItineraryQuery {
  const ctx = useContext(ItineraryContext);
  if (!ctx) {
    throw new Error('useItinerary must be used within an ItineraryProvider');
  }
  return ctx;
}
