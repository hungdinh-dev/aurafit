import { Trans, useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { Button, Text, TextField, spacing, useTheme } from '@/ui';

import { AuthNotice, GoogleButton, IconTile, InfoList, OrDivider, StepNumber } from './components';
import { authErrorMessage } from './errors';
import { AuthIcon } from './icons';
import { OtpInput } from './OtpInput';
import { OTP_LENGTH, formatCountdown } from './otp';
import { isIosWeb } from './platform';
import type { EmailOtpFlow } from './useEmailOtpFlow';
import type { useGoogleSignIn } from './useGoogleSignIn';

/*
 * Step views of the sign-in screen (LoginOtp.dc.html – screen 64). Each returns direct children of
 * the screen's column; the flexible spacer pushes the footer to the bottom.
 */

type GoogleState = ReturnType<typeof useGoogleSignIn>;

function Spacer() {
  return <View style={styles.spacer} />;
}

/**
 * Google only (the sign-in while `EMAIL_CODE_SIGN_IN` is off). The button never waits for the
 * provider check: with nothing else on the screen, hiding it would leave the page empty.
 */
export function GoogleStep({ google }: { google: GoogleState }) {
  const { t } = useTranslation(['auth', 'common']);
  return (
    <>
      <View style={styles.titleBlock}>
        <Text variant="largeTitle" accessibilityRole="header">
          {t('auth:signIn.title')}
        </Text>
        <Text variant="body" color="secondary">
          {t('auth:signIn.subtitleGoogleOnly')}
        </Text>
      </View>
      <View style={styles.group}>
        <GoogleButton loading={google.loading} onPress={google.start} />
        {google.error ? (
          <Text variant="footnote" color="destructive" accessibilityRole="alert" style={styles.caption}>
            {authErrorMessage(google.error, t)}
          </Text>
        ) : null}
      </View>
      <Spacer />
      <Text variant="footnote" color="secondary" align="center">
        {t('auth:welcome.legal')}
      </Text>
    </>
  );
}

/**
 * Email form, with Google above it when available (users land here from Welcome's "Already have an
 * account? Sign in" and from the survey's save screen, so it is the only sign-in screen on every platform).
 */
export function EmailStep({ flow, google }: { flow: EmailOtpFlow; google: GoogleState }) {
  const { t } = useTranslation(['auth', 'common']);
  const showGoogle = google.available;
  return (
    <>
      <View style={styles.titleBlock}>
        <Text variant="largeTitle" accessibilityRole="header">
          {t('auth:signIn.title')}
        </Text>
        <Text variant="body" color="secondary">
          {showGoogle ? t('auth:signIn.subtitle') : t('auth:signIn.subtitleEmailOnly')}
        </Text>
      </View>

      {showGoogle ? (
        <>
          <View style={styles.group}>
            <GoogleButton loading={google.loading} onPress={google.start} />
            {isIosWeb() ? (
              <Text variant="footnote" color="secondary" style={styles.caption}>
                {t('auth:signIn.googleHint')}
              </Text>
            ) : null}
            {google.error ? (
              <Text variant="footnote" color="destructive" style={styles.caption}>
                {authErrorMessage(google.error, t)}
              </Text>
            ) : null}
          </View>
          <OrDivider label={t('auth:signIn.or')} />
        </>
      ) : null}

      <View style={styles.group}>
        <TextField
          label={t('auth:signIn.emailLabel')}
          placeholder={t('auth:signIn.emailPlaceholder')}
          value={flow.email}
          onChangeText={flow.setEmail}
          editable={!flow.sending}
          autoFocus
          autoCapitalize="none"
          autoCorrect={false}
          spellCheck={false}
          keyboardType="email-address"
          inputMode="email"
          textContentType="emailAddress"
          autoComplete="email"
          returnKeyType="send"
          onSubmitEditing={() => flow.requestCode(false)}
          error={!!flow.sendError}
          message={flow.sendError ? authErrorMessage(flow.sendError, t, 'email') : undefined}
        />
        <Button
          title={flow.sending ? t('auth:signIn.sending') : t('auth:signIn.sendCode')}
          loading={flow.sending}
          disabled={!flow.emailValid}
          onPress={() => flow.requestCode(false)}
          style={styles.sendButton}
        />
      </View>

      <Spacer />
      <Text variant="footnote" color="secondary" align="center">
        {t('auth:welcome.legal')}
      </Text>
    </>
  );
}

/** 6-digit code with wrong / expired states, resend countdown and "change email". */
export function CodeStep({ flow }: { flow: EmailOtpFlow }) {
  const { t } = useTranslation(['auth', 'common']);
  const email = flow.sent?.email ?? flow.email.trim();
  const inlineError = flow.verifyError
    ? authErrorMessage(flow.verifyError, t, 'code')
    : flow.sendError
      ? authErrorMessage(flow.sendError, t, 'email')
      : null;
  const complete = flow.code.length === OTP_LENGTH;

  return (
    <>
      <View style={styles.titleBlock}>
        <Text variant="largeTitle" accessibilityRole="header">
          {t('auth:signIn.codeTitle')}
        </Text>
        <Text variant="body" color="secondary">
          <Trans
            t={t}
            i18nKey="auth:signIn.codeSent"
            values={{ email, minutes: flow.codeMinutes }}
            components={{ bold: <Text variant="body" weight="600" /> }}
          />
        </Text>
      </View>

      <View style={styles.codeGroup}>
        <Text variant="footnote" color="secondary" style={styles.caption}>
          {t('auth:signIn.codeLabel')}
        </Text>
        <OtpInput
          value={flow.code}
          onChangeText={flow.changeCode}
          accessibilityLabel={t('auth:signIn.codeLabel')}
          accessibilityHint={t('auth:signIn.codeHelp')}
          error={flow.wrong}
          disabled={flow.expired}
          autoFocus
          testID="otp-input"
        />
        <Text variant="footnote" color="secondary" style={styles.caption}>
          {t('auth:signIn.codeHelp')}
        </Text>

        {flow.wrong ? (
          <AuthNotice tone="danger" title={t('auth:signIn.wrongTitle')} body={t('auth:signIn.wrongBody')} />
        ) : null}
        {flow.expired ? (
          <AuthNotice
            tone="warning"
            title={t('auth:signIn.expiredTitle')}
            body={t('auth:signIn.expiredBody', { minutes: flow.codeMinutes })}
          />
        ) : null}
        {inlineError ? (
          <Text variant="footnote" color="destructive" accessibilityRole="alert" style={styles.caption}>
            {inlineError}
          </Text>
        ) : null}
        {flow.notice ? (
          <Text variant="footnote" color="secondary" accessibilityLiveRegion="polite" style={styles.caption}>
            {flow.notice}
          </Text>
        ) : null}

        <View style={styles.links}>
          {flow.expired ? (
            <View />
          ) : flow.resendIn > 0 ? (
            <Text variant="subheadline" color="secondary" style={styles.caption}>
              {t('auth:signIn.resendIn', { time: formatCountdown(flow.resendIn) })}
            </Text>
          ) : (
            <Button
              title={t('auth:signIn.resend')}
              variant="plain"
              size="small"
              loading={flow.sending}
              onPress={() => flow.requestCode(true)}
            />
          )}
          <Button title={t('auth:signIn.changeEmail')} variant="plain" size="small" onPress={flow.toEmail} />
        </View>
      </View>

      <Spacer />
      <View style={styles.group}>
        <Text variant="footnote" color="secondary" align="center">
          {t('auth:signIn.spamHint')}
        </Text>
        {flow.expired ? (
          <Button title={t('auth:signIn.newCode')} loading={flow.sending} onPress={() => flow.requestCode(true)} />
        ) : complete && !flow.wrong ? (
          <Button title={t('auth:signIn.verify')} loading={flow.verifying} onPress={() => flow.submitCode(flow.code)} />
        ) : (
          <Button
            title={flow.wrong ? t('auth:signIn.fixCode') : t('auth:signIn.enterAllDigits')}
            variant="gray"
            disabled
          />
        )}
      </View>
    </>
  );
}

/** The beta allowlist (or sign-up settings) refused this address. */
export function NotInvitedStep({ flow }: { flow: EmailOtpFlow }) {
  const { t } = useTranslation(['auth', 'common']);
  const { colors } = useTheme();
  return (
    <>
      <View style={styles.hero}>
        <IconTile name="mail" />
        <Text variant="title" accessibilityRole="header" style={styles.heroTitle}>
          {t('auth:notInvited.title')}
        </Text>
        <Text variant="body" color="secondary">
          <Trans
            t={t}
            i18nKey="auth:notInvited.body"
            values={{ email: flow.email.trim() }}
            components={{ bold: <Text variant="body" weight="600" /> }}
          />
        </Text>
      </View>
      <InfoList
        items={[
          {
            key: 'other-email',
            leading: <AuthIcon name="info" color={colors.tint} />,
            text: t('auth:notInvited.otherEmailTip'),
          },
        ]}
      />
      <Spacer />
      <Button title={t('auth:notInvited.useOtherEmail')} onPress={flow.toEmail} />
    </>
  );
}

/** iPhone Safari, not installed yet: suggest installing first (separate storage → new sign-in). */
export function InstallFirstStep({ flow }: { flow: EmailOtpFlow }) {
  const { t } = useTranslation(['auth', 'common']);
  const steps = [t('auth:installFirst.step1'), t('auth:installFirst.step2'), t('auth:installFirst.step3')];
  return (
    <>
      <View style={styles.hero}>
        <IconTile name="phonePlus" tinted />
        <Text variant="title" accessibilityRole="header" style={styles.heroTitle}>
          {t('auth:installFirst.title')}
        </Text>
        <Text variant="body" color="secondary">
          {t('auth:installFirst.body')}
        </Text>
      </View>
      <InfoList
        accessibilityLabel={t('auth:installFirst.stepsLabel')}
        items={steps.map((text, i) => ({ key: `step-${i + 1}`, leading: <StepNumber n={i + 1} />, text }))}
      />
      <Spacer />
      <View style={styles.group}>
        <Button title={t('auth:installFirst.continueInBrowser')} variant="gray" onPress={flow.continueFromInstall} />
        <Text variant="footnote" color="secondary" align="center">
          {t('auth:installFirst.browserNote')}
        </Text>
      </View>
    </>
  );
}

const styles = StyleSheet.create({
  spacer: { flexGrow: 1 },
  titleBlock: { gap: spacing.sm },
  group: { gap: spacing.sm },
  codeGroup: { gap: 10 },
  caption: { paddingHorizontal: spacing.xs },
  sendButton: { marginTop: spacing.sm },
  links: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: spacing.sm },
  hero: { gap: 14 },
  heroTitle: { fontSize: 28, lineHeight: 34 },
});
