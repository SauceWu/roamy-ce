import { Tabs } from 'expo-router';
import { CalendarDays, Compass, Heart, Plus, UserRound } from 'lucide-react-native';
import type { ComponentProps } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Glass } from '@/chrome/Glass';
import { ItineraryProvider } from '@/hooks/ItineraryProvider';
import { color, radius, spacing } from '@/theme/tokens';

// 5-slot bottom tab bar in the UI-SPEC order: 规划 / 行程 / ＋FAB / 收藏 / 我的.
// 规划(index) + 行程(trip) are REAL routes; 收藏(favorites) + 我的(profile) are
// present-but-empty placeholder tabs (visible, no v1 behavior). The center ＋ is a
// lifted coral FAB (chrome stays Glass; the FAB itself is SOLID coral per UI-SPEC).

type IconName = typeof Compass;

function TabIcon({ Icon, focused }: { Icon: IconName; focused: boolean }) {
  return <Icon size={24} color={focused ? color.coral : color.muted} strokeWidth={focused ? 2.4 : 2} />;
}

/** Center ＋ FAB — solid coral, lifted above the bar. Routes to the planner (规划). */
function CenterFab({ onPress }: { onPress?: () => void }) {
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel="新建行程"
      style={({ pressed }) => [styles.fab, pressed && styles.fabPressed]}
    >
      <Plus size={26} color="#FFFFFF" strokeWidth={2.6} />
    </Pressable>
  );
}

export default function TabsLayout() {
  const insets = useSafeAreaInsets();

  const screenOptions: ComponentProps<typeof Tabs>['screenOptions'] = {
    headerShown: false,
    tabBarShowLabel: true,
    tabBarActiveTintColor: color.coral,
    tabBarInactiveTintColor: color.muted,
    // Render the floating bar background with Glass chrome (opaque fallback built in).
    tabBarBackground: () => <Glass style={StyleSheet.absoluteFill} />,
    tabBarStyle: {
      position: 'absolute',
      left: spacing.screenGutter,
      right: spacing.screenGutter,
      bottom: Math.max(insets.bottom, spacing.md),
      height: 64,
      borderRadius: radius.tab,
      borderTopWidth: 0,
      backgroundColor: 'transparent',
      elevation: 0,
      overflow: 'hidden',
    },
    tabBarItemStyle: { paddingVertical: spacing.sm },
  };

  return (
    <ItineraryProvider>
      <Tabs screenOptions={screenOptions}>
      <Tabs.Screen
        name="index"
        options={{
          title: '规划',
          tabBarAccessibilityLabel: '规划行程',
          tabBarIcon: ({ focused }) => <TabIcon Icon={Compass} focused={focused} />,
        }}
      />
      <Tabs.Screen
        name="trip"
        options={{
          title: '行程',
          tabBarAccessibilityLabel: '查看行程',
          tabBarIcon: ({ focused }) => <TabIcon Icon={CalendarDays} focused={focused} />,
        }}
      />
      <Tabs.Screen
        name="new"
        options={{
          title: '',
          tabBarAccessibilityLabel: '新建行程',
          tabBarButton: (props) => (
            <View style={styles.fabSlot} pointerEvents="box-none">
              <CenterFab onPress={props.onPress as () => void} />
            </View>
          ),
        }}
      />
      <Tabs.Screen
        name="favorites"
        options={{
          title: '收藏',
          tabBarAccessibilityLabel: '我的收藏',
          tabBarIcon: ({ focused }) => <TabIcon Icon={Heart} focused={focused} />,
        }}
      />
      <Tabs.Screen
        name="profile"
        options={{
          title: '我的',
          tabBarAccessibilityLabel: '我的',
          tabBarIcon: ({ focused }) => <TabIcon Icon={UserRound} focused={focused} />,
        }}
      />
      </Tabs>
    </ItineraryProvider>
  );
}

const styles = StyleSheet.create({
  fabSlot: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  fab: {
    width: 48,
    height: 48,
    borderRadius: radius.fab,
    marginBottom: 18, // lift above the bar
    backgroundColor: color.coral,
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: color.coral,
    shadowOpacity: 0.35,
    shadowRadius: 12,
    shadowOffset: { width: 0, height: 6 },
    elevation: 6,
  },
  fabPressed: {
    backgroundColor: color.coralPressed,
  },
});
