import { ApiError } from '@roamy/api-client';
import type { CredentialsInputT } from '@roamy/auth';
import { router } from 'expo-router';
import { AtSign, Lock } from 'lucide-react-native';
import { useState } from 'react';
import { Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import type { TextStyle } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useAuth } from '@/auth/AuthProvider';
import { CardField } from '@/components/CardField';
import { StickyCTA } from '@/components/StickyCTA';
import { color, spacing, type } from '@/theme/tokens';

// login.tsx — explicit login / register screen (AUTH-05: web needs an explicit login screen;
// native uses the same screen). Built ENTIRELY from the Phase-4 design system primitives
// (CardField inputs / StickyCTA submit / tokens colors) — no new visual language.
//
// Email OR phone + password → AuthProvider.login / .register. On success it routes back to the
// source screen (router.back() if possible, else replace to the tabs). On 401 it shows a
// FRIENDLY "credentials wrong" message that does NOT reveal whether the account exists
// (anti-enumeration mirror of the server's uniform 401). It never renders the raw ApiError body.

const webNoOutline =
  Platform.OS === 'web' ? ({ outlineStyle: 'none' } as unknown as TextStyle) : null;

export const LOGIN_COPY = {
  loginTitle: '登录 Roamy',
  registerTitle: '注册 Roamy',
  identifierLabel: '邮箱或手机',
  identifierPlaceholder: 'you@example.com 或手机号',
  passwordLabel: '密码',
  passwordPlaceholder: '至少 8 位',
  loginCta: '登录',
  registerCta: '注册',
  toRegister: '没有账号？去注册',
  toLogin: '已有账号？去登录',
  badCredentials: '邮箱/手机或密码错误',
  genericError: '出了点问题，请稍后再试',
} as const;

/** Pure builder: an identifier string + password → CredentialsInputT (email XOR phone). */
export function buildCredentials(identifier: string, password: string): CredentialsInputT {
  const trimmed = identifier.trim();
  const isEmail = trimmed.includes('@');
  return {
    email: isEmail ? trimmed : null,
    phone: isEmail ? null : trimmed,
    password,
  };
}

function messageFor(error: ApiError | null): string | null {
  if (!error) return null;
  if (error.kind === 'unauthorized' || error.kind === 'invalid_input') {
    return LOGIN_COPY.badCredentials;
  }
  return LOGIN_COPY.genericError;
}

export default function LoginScreen() {
  const insets = useSafeAreaInsets();
  const { login, register } = useAuth();
  const [mode, setMode] = useState<'login' | 'register'>('login');
  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<ApiError | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const isRegister = mode === 'register';

  const goBack = () => {
    if (router.canGoBack()) {
      router.back();
    } else {
      router.replace('/(tabs)');
    }
  };

  const submit = async () => {
    if (submitting) return;
    setError(null);
    setSubmitting(true);
    try {
      const creds = buildCredentials(identifier, password);
      if (isRegister) {
        await register(creds);
      } else {
        await login(creds);
      }
      goBack();
    } catch (cause) {
      setError(cause instanceof ApiError ? cause : new ApiError('network', cause));
    } finally {
      setSubmitting(false);
    }
  };

  const errorText = messageFor(error);

  return (
    <View style={styles.screen}>
      <ScrollView
        contentContainerStyle={{ padding: spacing.screenGutter, paddingTop: insets.top + spacing.xl, gap: spacing.md }}
        keyboardShouldPersistTaps="handled"
      >
        <Text style={styles.title}>{isRegister ? LOGIN_COPY.registerTitle : LOGIN_COPY.loginTitle}</Text>

        <CardField label={LOGIN_COPY.identifierLabel} Icon={AtSign}>
          <TextInput
            value={identifier}
            onChangeText={setIdentifier}
            placeholder={LOGIN_COPY.identifierPlaceholder}
            placeholderTextColor={color.muted}
            autoCapitalize="none"
            autoCorrect={false}
            keyboardType="email-address"
            accessibilityLabel={LOGIN_COPY.identifierLabel}
            style={[styles.input, webNoOutline]}
          />
        </CardField>

        <CardField label={LOGIN_COPY.passwordLabel} Icon={Lock}>
          <TextInput
            value={password}
            onChangeText={setPassword}
            placeholder={LOGIN_COPY.passwordPlaceholder}
            placeholderTextColor={color.muted}
            secureTextEntry
            autoCapitalize="none"
            autoCorrect={false}
            accessibilityLabel={LOGIN_COPY.passwordLabel}
            style={[styles.input, webNoOutline]}
          />
        </CardField>

        {errorText ? (
          <Text style={styles.error} accessibilityLiveRegion="polite">
            {errorText}
          </Text>
        ) : null}

        <Pressable
          onPress={() => {
            setMode(isRegister ? 'login' : 'register');
            setError(null);
          }}
          accessibilityRole="button"
          style={styles.switchRow}
        >
          <Text style={styles.switchText}>{isRegister ? LOGIN_COPY.toLogin : LOGIN_COPY.toRegister}</Text>
        </Pressable>
      </ScrollView>

      <StickyCTA
        label={isRegister ? LOGIN_COPY.registerCta : LOGIN_COPY.loginCta}
        onPress={submit}
        disabled={submitting || identifier.trim().length === 0 || password.length === 0}
        bottomInset={insets.bottom}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: color.bg,
  },
  title: {
    ...type.h2,
    color: color.ink,
    marginBottom: spacing.sm,
  },
  input: {
    ...type.body,
    color: color.ink,
    paddingVertical: spacing.xs,
  },
  error: {
    ...type.meta,
    color: color.coral,
    fontWeight: '700',
  },
  switchRow: {
    alignSelf: 'flex-start',
    paddingVertical: spacing.sm,
  },
  switchText: {
    ...type.meta,
    color: color.ink2,
    fontWeight: '700',
  },
});
