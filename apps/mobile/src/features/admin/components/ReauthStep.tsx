import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ActivityIndicator, StyleSheet, View } from 'react-native';

import { GoogleButton } from '@/features/auth/components';
import { authErrorMessage } from '@/features/auth/errors';
import { useGoogleSignIn } from '@/features/auth/useGoogleSignIn';
import { useUser } from '@/lib/auth';
import type { AuthReturnPath } from '@/lib/authReturn';
import { Button, Screen, SymbolIcon, Text, radii, spacing, useTheme } from '@/ui';

import { REAUTH_WINDOW_MINUTES, type SurveyReturn, type ThemeReturn, type TrainingReturn } from '../reauth';
import type { ReauthGate } from '../useReauthGate';
import { Notice, adminContentStyle } from './common';

type Props = {
  gate: ReauthGate;
  /** Screen title (the step replaces the screen's content). */
  title: string;
  /** This screen, to come back to after Google (web). */
  path: AuthReturnPath;
  /** Its unsaved work, carried across the redirect. */
  work: ThemeReturn | SurveyReturn | TrainingReturn;
};

/**
 * "Xác minh lại" before publishing or rolling back: the server wants a sign-in within the last
 * 15 minutes, so the admin signs in with the same Google account again. States: ask, opening
 * Google, error, retrying (native only; on the web the page leaves and the screen opens again).
 */
export function ReauthStep({ gate, title, path, work }: Props) {
  const { t } = useTranslation(['admin', 'common']);
  const { t: tAuth } = useTranslation(['auth', 'common']);
  const { colors } = useTheme();
  const user = useUser();
  const [retrying, setRetrying] = useState(false);
  const publish = work.purpose === 'publish';

  const linked = user?.identities?.find((i) => i.provider === 'google')?.identity_data?.email;
  const email = typeof linked === 'string' ? linked : (user?.email ?? null);

  const google = useGoogleSignIn({
    request: () => ({
      loginHint: email ?? undefined,
      returnTicket: user ? { path, userId: user.id, data: work } : undefined,
    }),
    onSuccess: () => {
      setRetrying(true);
      // The gate clears this step when the retry ends (success or error).
      void gate.retry();
    },
    onStay: () => gate.setLeaving(false),
  });

  if (retrying) {
    return (
      <Screen title={title} contentStyle={adminContentStyle}>
        <View style={styles.retrying} accessibilityLiveRegion="polite">
          <ActivityIndicator color={colors.secondaryLabel} />
          <Text variant="body" color="secondary">
            {publish ? t('admin:reauth.retryingPublish') : t('admin:reauth.retryingRollback')}
          </Text>
        </View>
      </Screen>
    );
  }

  return (
    <Screen title={title} contentStyle={adminContentStyle}>
      <View style={styles.hero}>
        <View style={[styles.icon, { backgroundColor: colors.surface }]}>
          <SymbolIcon name="lock.shield.fill" size={26} color="tint" />
        </View>
        <Text variant="title" accessibilityRole="header">
          {t('admin:reauth.title')}
        </Text>
        <Text variant="body" color="secondary">
          {publish
            ? t('admin:reauth.bodyPublish', { minutes: REAUTH_WINDOW_MINUTES })
            : t('admin:reauth.bodyRollback', { minutes: REAUTH_WINDOW_MINUTES })}
        </Text>
      </View>

      <View style={styles.group}>
        {email ? <Text variant="subheadline">{t('admin:reauth.pickAccount', { email })}</Text> : null}
        <GoogleButton
          title={t('admin:reauth.google')}
          loading={google.loading}
          onPress={() => {
            gate.setLeaving(true);
            google.start();
          }}
        />
        {google.error ? (
          <Text variant="footnote" color="destructive" accessibilityRole="alert" style={styles.caption}>
            {authErrorMessage(google.error, tAuth)}
          </Text>
        ) : null}
        <Text variant="footnote" color="secondary" style={styles.caption}>
          {publish ? t('admin:reauth.afterPublish') : t('admin:reauth.afterRollback')}
        </Text>
        <Button title={t('common:actions.cancel')} variant="plain" disabled={google.loading} onPress={gate.cancel} />
      </View>
    </Screen>
  );
}

/** Back from Google: says what to do next, until the publish / roll back goes through. */
export function ConfirmedNotice({ gate }: { gate: ReauthGate }) {
  const { t } = useTranslation('admin');
  if (!gate.confirmed) return null;
  return (
    <Notice
      symbol="checkmark.seal.fill"
      title={t('reauth.confirmedTitle')}
      text={
        gate.confirmed === 'publish'
          ? t('reauth.confirmedPublish', { minutes: REAUTH_WINDOW_MINUTES })
          : t('reauth.confirmedRollback', { minutes: REAUTH_WINDOW_MINUTES })
      }
    />
  );
}

const styles = StyleSheet.create({
  hero: { gap: spacing.sm },
  icon: { width: 52, height: 52, borderRadius: radii.inner, alignItems: 'center', justifyContent: 'center' },
  group: { gap: spacing.md },
  caption: { paddingHorizontal: spacing.xs },
  retrying: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, paddingVertical: spacing.xl },
});
