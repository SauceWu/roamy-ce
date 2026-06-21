import { deleteItinerary, listItineraries } from '@roamy/api-client';
import type { SavedItinerary } from '@roamy/api-client';
import { router } from 'expo-router';
import { CalendarDays, ChevronRight, MapPin, Trash2 } from 'lucide-react-native';
import { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, Alert, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { apiConfig } from '@/auth/apiConfig';
import { useAuth } from '@/auth/AuthProvider';
import { ResultScreen } from '@/components/ResultScreen';
import { EmptyState } from '@/states/EmptyState';
import { ErrorState } from '@/states/ErrorState';
import { color, radius, spacing, type } from '@/theme/tokens';

// 收藏 (favorites) — the saved-itineraries list (success criterion 2 + PLACE-02 frontend).
//
//   authed → listItineraries(apiConfig) (server-guaranteed NEWEST-FIRST, used as-is — NO client
//            re-sort), rendered as cards (PlaceCard-style + tokens). Tapping a card OPENS it by
//            re-rendering ResultScreen with the itinerary prop — it does NOT call useItineraryQuery
//            / OpenAI (the saved itinerary is rendered directly). Each card has a delete control
//            guarded by an Alert.alert confirmation → deleteItinerary → removed from the list.
//   anon   → EmptyState whose CTA routes to /login.
//   loading/error → designed states (no raw error body).

export const FAVORITES_COPY = {
  title: '我的收藏',
  daysSuffix: ' 天',
  deleteTitle: '删除这份行程？',
  deleteMessage: '删除后无法恢复。',
  deleteCancel: '取消',
  deleteConfirm: '删除',
  deleteFailedTitle: '删除失败',
  deleteFailedMessage: '请稍后重试。',
  anonHeading: '登录后查看收藏',
} as const;

type LoadState = 'loading' | 'ready' | 'error';

function summarize(saved: SavedItinerary): { title: string; destination: string; days: number } {
  const it = saved.itinerary;
  return {
    title: it.title ?? it.destination,
    destination: it.destination,
    days: it.days.length,
  };
}

export default function FavoritesScreen() {
  const insets = useSafeAreaInsets();
  const { status } = useAuth();
  const [loadState, setLoadState] = useState<LoadState>('loading');
  const [items, setItems] = useState<SavedItinerary[]>([]);
  const [open, setOpen] = useState<SavedItinerary | null>(null);

  const load = useCallback(() => {
    if (status !== 'authed') return;
    setLoadState('loading');
    listItineraries(apiConfig)
      .then((list) => {
        setItems(list); // server newest-first — used as-is, no client re-sort
        setLoadState('ready');
      })
      .catch(() => setLoadState('error'));
  }, [status]);

  useEffect(() => {
    if (status === 'authed') load();
  }, [status, load]);

  const confirmDelete = useCallback((saved: SavedItinerary) => {
    Alert.alert(FAVORITES_COPY.deleteTitle, FAVORITES_COPY.deleteMessage, [
      { text: FAVORITES_COPY.deleteCancel, style: 'cancel' },
      {
        text: FAVORITES_COPY.deleteConfirm,
        style: 'destructive',
        onPress: () => {
          deleteItinerary(saved.id, apiConfig)
            .then(() => setItems((prev) => prev.filter((x) => x.id !== saved.id)))
            .catch(() => {
              // Keep the row (list stays the source of truth) AND tell the user the delete
              // failed — otherwise a silently-dropped error looks like the row "came back"
              // on the next refresh, which is confusing.
              Alert.alert(FAVORITES_COPY.deleteFailedTitle, FAVORITES_COPY.deleteFailedMessage);
            });
        },
      },
    ]);
  }, []);

  // Auth hydration in flight (reading the persisted token from SecureStore / localStorage).
  // Show a loading affordance — a returning logged-in user must NOT flash the anon empty state.
  if (status === 'loading') {
    return (
      <View testID="favorites-loading" style={[styles.center, { backgroundColor: color.bg }]}>
        <ActivityIndicator color={color.coral} />
      </View>
    );
  }

  // Anonymous → guide to login (reuse EmptyState; CTA goes to /login).
  if (status === 'anon') {
    return <EmptyState onPlan={() => router.push('/login')} />;
  }

  // Opened a saved itinerary → render it DIRECTLY via ResultScreen (no OpenAI re-call).
  if (open) {
    return <ResultScreen itinerary={open.itinerary} onBack={() => setOpen(null)} />;
  }

  if (loadState === 'loading') {
    return (
      <View style={[styles.center, { backgroundColor: color.bg }]}>
        <ActivityIndicator color={color.coral} />
      </View>
    );
  }

  if (loadState === 'error') {
    return <ErrorState onRetry={load} />;
  }

  if (items.length === 0) {
    return <EmptyState onPlan={() => router.navigate('/(tabs)')} />;
  }

  return (
    <View style={styles.screen}>
      <ScrollView
        contentContainerStyle={{
          padding: spacing.screenGutter,
          paddingTop: insets.top + spacing.lg,
          paddingBottom: insets.bottom + 96,
          gap: spacing.md,
        }}
      >
        <Text style={styles.title}>{FAVORITES_COPY.title}</Text>

        {items.map((saved) => {
          const s = summarize(saved);
          return (
            <View key={saved.id} style={styles.card}>
              <Pressable
                style={styles.cardMain}
                accessibilityRole="button"
                accessibilityLabel={`打开 ${s.title}`}
                onPress={() => setOpen(saved)}
              >
                <View style={styles.cardBody}>
                  <Text style={styles.cardTitle} numberOfLines={1}>
                    {s.title}
                  </Text>
                  <View style={styles.metaRow}>
                    <MapPin size={13} color={color.muted} strokeWidth={2.2} />
                    <Text style={styles.meta}>{s.destination}</Text>
                    <CalendarDays size={13} color={color.muted} strokeWidth={2.2} />
                    <Text style={styles.meta}>
                      {s.days}
                      {FAVORITES_COPY.daysSuffix}
                    </Text>
                  </View>
                </View>
                <ChevronRight size={18} color={color.muted} strokeWidth={2.2} />
              </Pressable>

              <Pressable
                accessibilityRole="button"
                accessibilityLabel={`删除 ${s.title}`}
                onPress={() => confirmDelete(saved)}
                style={({ pressed }) => [styles.deleteBtn, pressed && styles.deletePressed]}
              >
                <Trash2 size={18} color={color.coral} strokeWidth={2.2} />
              </Pressable>
            </View>
          );
        })}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: color.bg,
  },
  center: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  title: {
    ...type.h2,
    color: color.ink,
    marginBottom: spacing.xs,
  },
  card: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: color.surface,
    borderRadius: radius.card,
    padding: spacing.md,
    gap: spacing.sm,
  },
  cardMain: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
  cardBody: {
    flex: 1,
    gap: spacing.xs,
  },
  cardTitle: {
    ...type.cardTitle,
    color: color.ink,
  },
  metaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
  },
  meta: {
    ...type.meta,
    color: color.muted,
    marginRight: spacing.sm,
  },
  deleteBtn: {
    width: 40,
    height: 40,
    borderRadius: radius.icon,
    backgroundColor: color.coralSoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  deletePressed: {
    opacity: 0.7,
  },
});
