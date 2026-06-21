import { Redirect } from 'expo-router';

// Center ＋ FAB slot. v1 has no separate "create" flow — the FAB simply jumps to the
// planner (规划). Kept as a route so the 5-slot tab bar has its center anchor.
export default function NewRoute() {
  return <Redirect href="/(tabs)" />;
}
