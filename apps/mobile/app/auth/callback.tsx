import { Redirect, useLocalSearchParams, useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ActivityIndicator, Platform, StyleSheet, View } from 'react-native';

import { IconTile } from '@/features/auth/components';
import { callbackErrorMessage } from '@/features/auth/errors';
import { completeAuthFromUrl, completeWebAuthRedirect, signOut } from '@/lib/auth';
import {
  authReturnOutcome,
  clearAuthReturn,
  confirmAuthReturn,
  loadAuthReturn,
  type AuthReturnPath,
} from '@/lib/authReturn';
import { isSupabaseConfigured, supabase } from '@/lib/supabase';
import { Button, Screen, Text, dialog, spacing, useTheme } from '@/ui';

type Status = { kind: 'working' } | { kind: 'done'; to?: AuthReturnPath } | { kind: 'error'; error: unknown };

/**
 * Landing route of auth redirects.
 * - Web: Google (and email links) come back to `<origin>/auth/callback?code=…`. The Supabase client
 *   already exchanged the code while starting up (`detectSessionInUrl`); this screen reads the
 *   outcome, then goes to "/" (→ onboarding or tabs), or shows an error with a way back.
 *   With a return ticket (admin confirming with Google, lib/authReturn) it goes back to that screen.
 * - Native: aurafit://auth/callback opened outside the auth session (e.g. after a cold start).
 *   Exchanges the PKCE code, then goes back to "/".
 */
export default function AuthCallback() {
  const { t } = useTranslation(['auth', 'common']);
  const router = useRouter();
  const { colors } = useTheme();
  const params = useLocalSearchParams<{ code?: string; error?: string; error_description?: string }>();
  const [status, setStatus] = useState<Status>({ kind: 'working' });

  /** Web: back to the screen that asked for a confirmation, or undefined when none did. */
  const resume = async (error: unknown): Promise<Status | undefined> => {
    const ticket = loadAuthReturn();
    const { data } = await supabase.auth.getSession();
    const outcome = authReturnOutcome(ticket, data.session?.user.id ?? null);
    if (!ticket || outcome === 'none') return undefined;
    if (outcome === 'wrongAccount') {
      // Another Google account was picked and its session replaced the admin's: don't stay in it.
      clearAuthReturn();
      await signOut().catch(() => {});
      void dialog.notify({ title: t('auth:callback.wrongAccountTitle'), message: t('auth:callback.wrongAccountBody') });
      return { kind: 'done' };
    }
    if (error) {
      // Cancelled or failed: still signed in as before, the work is in the ticket.
      void dialog.notify({ title: t('auth:callback.confirmFailedTitle'), message: callbackErrorMessage(error, t) });
    } else confirmAuthReturn(ticket);
    return { kind: 'done', to: ticket.path };
  };

  useEffect(() => {
    let active = true;
    const finish = (next: Status) => {
      if (active) setStatus(next);
    };
    if (Platform.OS === 'web') {
      if (!isSupabaseConfigured) finish({ kind: 'done' });
      else
        completeWebAuthRedirect(params).then(
          async () => finish((await resume(null).catch(() => undefined)) ?? { kind: 'done' }),
          async (error: unknown) => finish((await resume(error).catch(() => undefined)) ?? { kind: 'error', error })
        );
    } else {
      const query = new URLSearchParams(
        Object.entries(params).filter((e): e is [string, string] => typeof e[1] === 'string')
      ).toString();
      const run =
        isSupabaseConfigured && query ? completeAuthFromUrl(`aurafit://auth/callback?${query}`) : Promise.resolve();
      run.catch(() => {}).finally(() => finish({ kind: 'done' }));
    }
    return () => {
      active = false;
    };
    // Run once for the URL that opened this screen.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  if (status.kind === 'done') return <Redirect href={status.to ?? '/'} />;

  if (status.kind === 'error') {
    return (
      <Screen contentStyle={styles.content} gap={spacing.xl}>
        <View style={styles.hero}>
          <IconTile name="alert" />
          <Text variant="title" accessibilityRole="header" style={styles.title}>
            {t('auth:callback.errorTitle')}
          </Text>
          <Text variant="body" color="secondary" accessibilityRole="alert">
            {callbackErrorMessage(status.error, t)}
          </Text>
        </View>
        <View style={styles.spacer} />
        <View style={styles.actions}>
          <Button title={t('auth:callback.signInAgain')} onPress={() => router.replace('/sign-in')} />
          <Button title={t('auth:callback.backToStart')} variant="plain" onPress={() => router.replace('/')} />
        </View>
      </Screen>
    );
  }

  return (
    <View
      style={[styles.center, { backgroundColor: colors.background }]}
      accessibilityLabel={t('auth:callback.working')}
      accessibilityRole="progressbar">
      <ActivityIndicator color={colors.tint} />
      {Platform.OS === 'web' ? (
        <Text variant="subheadline" color="secondary">
          {t('auth:callback.working')}
        </Text>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: spacing.md },
  content: { flexGrow: 1 },
  hero: { gap: 14, paddingTop: spacing.xxl },
  title: { fontSize: 28, lineHeight: 34 },
  spacer: { flexGrow: 1 },
  actions: { gap: spacing.sm, alignItems: 'stretch' },
});
