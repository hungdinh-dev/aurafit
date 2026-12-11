import { useMutation } from '@tanstack/react-query';
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ActivityIndicator, StyleSheet, View } from 'react-native';

import { AuthNotice } from '@/features/auth/components';
import { authErrorMessage, classifyAuthError } from '@/features/auth/errors';
import { OtpInput } from '@/features/auth/OtpInput';
import { OTP_LENGTH, formatCountdown, useNow } from '@/features/auth/otp';
import { OTP_TTL_SECONDS, useVerifyEmailOtp } from '@/lib/auth';
import { Button, Screen, SymbolIcon, Text, haptics, radii, spacing, useTheme } from '@/ui';

import { sendReauthCode } from '../api';
import { REAUTH_WINDOW_MINUTES, codeState, maskEmail, rememberSentCode, usableSentCode, type SentCode } from '../reauth';
import type { ReauthPurpose } from '../useReauthGate';
import { adminContentStyle } from './common';

type Props = {
  /** The signed-in account's email (the code goes there). */
  email: string | null;
  purpose: ReauthPurpose;
  /** Screen title (the step replaces the screen's content). */
  title: string;
  onCancel: () => void;
  /** Code verified (the session is fresh): retry the publish / roll back. */
  onVerified: () => Promise<void>;
};

const CODE_MINUTES = Math.round(OTP_TTL_SECONDS / 60);

/**
 * "Xác minh lại" before publishing or rolling back: the server wants a sign-in within the last
 * 15 minutes. Sends a 6-digit code to the account's own email (masked on screen), verifies it –
 * a fresh session for the same user – and hands back to retry the action. States: send, code,
 * wrong code, expired code, resend countdown, retrying.
 */
export function ReauthStep({ email, purpose, title, onCancel, onVerified }: Props) {
  const { t } = useTranslation(['admin', 'common']);
  const { t: tAuth } = useTranslation(['auth', 'common']);
  const { colors } = useTheme();
  const [sent, setSent] = useState<SentCode | null>(() => (email ? usableSentCode(email) : null));
  const [code, setCode] = useState('');
  const [failedCode, setFailedCode] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [retrying, setRetrying] = useState(false);
  const send = useMutation({ mutationFn: sendReauthCode });
  const verify = useVerifyEmailOtp();

  const now = useNow(!!sent && !retrying);
  const state = codeState(sent, code, failedCode, now);

  // "New code sent" disappears after a few seconds.
  useEffect(() => {
    if (!notice) return;
    const id = setTimeout(() => setNotice(null), 4000);
    return () => clearTimeout(id);
  }, [notice]);

  const masked = email ? maskEmail(email) : '';
  const body =
    purpose === 'publish'
      ? t('admin:reauth.bodyPublish', { minutes: REAUTH_WINDOW_MINUTES })
      : t('admin:reauth.bodyRollback', { minutes: REAUTH_WINDOW_MINUTES });

  const requestCode = (resend: boolean) => {
    if (!email || send.isPending) return;
    send.mutate(email, {
      onSuccess: () => {
        const next = { email, sentAt: Date.now() };
        rememberSentCode(next);
        setSent(next);
        setCode('');
        setFailedCode(null);
        verify.reset();
        if (resend) setNotice(t('admin:reauth.resent'));
      },
      onError: () => haptics.warning(),
    });
  };

  const submit = (value: string) => {
    if (!sent || value.length !== OTP_LENGTH || verify.isPending || state.expired || retrying) return;
    verify.mutate(
      { email: sent.email, token: value },
      {
        onSuccess: async () => {
          rememberSentCode(null);
          haptics.success();
          setRetrying(true);
          // The parent clears this step when the retry ends (success or error).
          await onVerified();
        },
        onError: (error) => {
          haptics.warning();
          if (classifyAuthError(error, 'code') === 'wrongCode') setFailedCode(value);
        },
      }
    );
  };

  const changeCode = (value: string) => {
    setCode(value);
    if (verify.isError) verify.reset();
    if (value.length === OTP_LENGTH && value !== failedCode) submit(value);
  };

  const verifyError =
    verify.isError && classifyAuthError(verify.error, 'code') !== 'wrongCode'
      ? authErrorMessage(verify.error, tAuth, 'code')
      : null;
  const sendError = send.isError ? authErrorMessage(send.error, tAuth, 'email') : null;
  const inlineError = verifyError ?? sendError;

  if (retrying) {
    return (
      <Screen title={title} contentStyle={adminContentStyle}>
        <View style={styles.retrying} accessibilityLiveRegion="polite">
          <ActivityIndicator color={colors.secondaryLabel} />
          <Text variant="body" color="secondary">
            {purpose === 'publish' ? t('admin:reauth.retryingPublish') : t('admin:reauth.retryingRollback')}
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
          {body}
        </Text>
      </View>

      {!email ? (
        <>
          <AuthNotice tone="warning" title={t('admin:reauth.noEmailTitle')} body={t('admin:reauth.noEmail', { minutes: REAUTH_WINDOW_MINUTES })} />
          <Button title={t('common:actions.back')} variant="gray" onPress={onCancel} />
        </>
      ) : !sent ? (
        <View style={styles.group}>
          <Text variant="subheadline">{t('admin:reauth.sendTo', { email: masked })}</Text>
          {sendError ? (
            <Text variant="footnote" color="destructive" accessibilityRole="alert" style={styles.caption}>
              {sendError}
            </Text>
          ) : null}
          <Button
            title={send.isPending ? t('admin:reauth.sending') : t('admin:reauth.send')}
            loading={send.isPending}
            onPress={() => requestCode(false)}
          />
          <Button title={t('common:actions.cancel')} variant="plain" onPress={onCancel} />
        </View>
      ) : (
        <View style={styles.group}>
          <Text variant="subheadline">{t('admin:reauth.sent', { email: masked, minutes: CODE_MINUTES })}</Text>
          <OtpInput
            value={code}
            onChangeText={changeCode}
            accessibilityLabel={t('admin:reauth.codeLabel')}
            accessibilityHint={t('admin:reauth.codeHelp')}
            error={state.wrong}
            disabled={state.expired}
            autoFocus
            testID="admin-reauth-otp"
          />
          <Text variant="footnote" color="secondary" style={styles.caption}>
            {t('admin:reauth.codeHelp')}
          </Text>

          {state.wrong ? (
            <AuthNotice tone="danger" title={t('admin:reauth.wrongTitle')} body={t('admin:reauth.wrongBody')} />
          ) : null}
          {state.expired ? (
            <AuthNotice
              tone="warning"
              title={t('admin:reauth.expiredTitle')}
              body={t('admin:reauth.expiredBody', { minutes: CODE_MINUTES })}
            />
          ) : null}
          {inlineError ? (
            <Text variant="footnote" color="destructive" accessibilityRole="alert" style={styles.caption}>
              {inlineError}
            </Text>
          ) : null}
          {notice ? (
            <Text variant="footnote" color="secondary" accessibilityLiveRegion="polite" style={styles.caption}>
              {notice}
            </Text>
          ) : null}

          {state.expired ? (
            <Button title={t('admin:reauth.newCode')} loading={send.isPending} onPress={() => requestCode(true)} />
          ) : (
            <>
              <Button
                title={verify.isPending ? t('admin:reauth.verifying') : t('admin:reauth.verify')}
                loading={verify.isPending}
                disabled={code.length !== OTP_LENGTH || state.wrong}
                onPress={() => submit(code)}
              />
              {state.resendIn > 0 ? (
                <Text variant="subheadline" color="secondary" align="center">
                  {t('admin:reauth.resendIn', { time: formatCountdown(state.resendIn) })}
                </Text>
              ) : (
                <Button
                  title={t('admin:reauth.resend')}
                  variant="plain"
                  size="medium"
                  loading={send.isPending}
                  onPress={() => requestCode(true)}
                />
              )}
            </>
          )}
          <Text variant="footnote" color="secondary" align="center">
            {t('admin:reauth.spamHint')}
          </Text>
          <Button title={t('common:actions.cancel')} variant="plain" size="medium" onPress={onCancel} />
        </View>
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  hero: { gap: spacing.sm },
  icon: { width: 52, height: 52, borderRadius: radii.inner, alignItems: 'center', justifyContent: 'center' },
  group: { gap: spacing.md },
  caption: { paddingHorizontal: spacing.xs },
  retrying: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, paddingVertical: spacing.xl },
});
