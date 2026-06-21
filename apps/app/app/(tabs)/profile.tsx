import { router } from 'expo-router';
import { LogOut, UserRound } from 'lucide-react-native';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useAuth } from '@/auth/AuthProvider';
import { color, radius, spacing, type } from '@/theme/tokens';

// 我的 (profile) — the minimal account screen (AUTH-05).
//
//   authed → a "已登录" identity marker + a logout button (AuthProvider.logout clears the token
//            from both the platform store and the api-client provider).
//   anon   → a guide-to-login entry.
//
// The session token is opaque (no client-side decode), so the identity shown is intentionally
// minimal; a real /me lookup is out of scope for this phase. Built from tokens + primitives only.

export const PROFILE_COPY = {
  title: '我的',
  loggedIn: '已登录',
  loggedInSub: '你的收藏会同步保存在账户里。',
  logout: '退出登录',
  anonHeading: '登录 Roamy',
  anonSub: '登录后即可保存并同步你的行程收藏。',
  login: '登录 / 注册',
} as const;

export default function ProfileScreen() {
  const insets = useSafeAreaInsets();
  const { status, logout } = useAuth();
  const isAuthed = status === 'authed';

  return (
    <View style={[styles.screen, { paddingTop: insets.top + spacing.xl }]}>
      <View style={styles.tile}>
        <UserRound size={40} color={color.coral} strokeWidth={2} />
      </View>

      <Text style={styles.title}>{isAuthed ? PROFILE_COPY.loggedIn : PROFILE_COPY.anonHeading}</Text>
      <Text style={styles.sub}>{isAuthed ? PROFILE_COPY.loggedInSub : PROFILE_COPY.anonSub}</Text>

      {isAuthed ? (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={PROFILE_COPY.logout}
          onPress={() => void logout()}
          style={({ pressed }) => [styles.action, styles.logout, pressed && styles.logoutPressed]}
        >
          <LogOut size={18} color={color.ink} strokeWidth={2.2} />
          <Text style={styles.logoutText}>{PROFILE_COPY.logout}</Text>
        </Pressable>
      ) : (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={PROFILE_COPY.login}
          onPress={() => router.push('/login')}
          style={({ pressed }) => [styles.action, styles.login, pressed && styles.loginPressed]}
        >
          <Text style={styles.loginText}>{PROFILE_COPY.login}</Text>
        </Pressable>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: color.bg,
    alignItems: 'center',
    padding: spacing.screenGutter,
    gap: spacing.md,
  },
  tile: {
    width: 96,
    height: 96,
    borderRadius: radius.card + spacing.md,
    backgroundColor: color.coralSoft,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: spacing.sm,
  },
  title: {
    ...type.h2,
    color: color.ink,
    textAlign: 'center',
  },
  sub: {
    ...type.body,
    color: color.ink2,
    textAlign: 'center',
    maxWidth: 300,
  },
  action: {
    marginTop: spacing.md,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.md,
    borderRadius: radius.tab + 1,
  },
  logout: {
    backgroundColor: color.surface,
    borderWidth: 1.5,
    borderColor: color.hairline,
  },
  logoutPressed: {
    opacity: 0.7,
  },
  logoutText: {
    ...type.cardTitle,
    color: color.ink,
  },
  login: {
    backgroundColor: color.coral,
  },
  loginPressed: {
    backgroundColor: color.coralPressed,
  },
  loginText: {
    ...type.cardTitle,
    color: color.surface,
  },
});
