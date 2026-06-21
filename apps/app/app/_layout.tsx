import { useFonts } from 'expo-font';
import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useEffect } from 'react';
import { View } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import * as SplashScreen from 'expo-splash-screen';

import { AuthProvider } from '@/auth/AuthProvider';
import { fontMap } from '@/theme/fonts';
import { color } from '@/theme/tokens';

// Keep the brand-neutral native splash up until the OFL fonts are ready, so the very
// first brand-faced paint already uses Bricolage/Hanken/Noto-SC (UI-SPEC: never the
// system face). 04-RESEARCH Pattern 4 — font gate before first paint.
void SplashScreen.preventAutoHideAsync();

export default function RootLayout() {
  const [loaded, error] = useFonts(fontMap);

  useEffect(() => {
    if (loaded || error) {
      void SplashScreen.hideAsync();
    }
  }, [loaded, error]);

  // Gate first paint: render nothing brand-faced until fonts resolve (or hard-fail).
  if (!loaded && !error) {
    return null;
  }

  return (
    <SafeAreaProvider>
      <AuthProvider>
        <View style={{ flex: 1, backgroundColor: color.bg }}>
          <StatusBar style="dark" />
          <Stack
            screenOptions={{
              headerShown: false,
              contentStyle: { backgroundColor: color.bg },
            }}
          >
            {/* The (tabs) group is the default app surface; login is a presented screen
                reached from the save login-gate and the favorites/profile anon CTAs. */}
            <Stack.Screen name="(tabs)" />
            <Stack.Screen name="login" options={{ presentation: 'modal' }} />
          </Stack>
        </View>
      </AuthProvider>
    </SafeAreaProvider>
  );
}
