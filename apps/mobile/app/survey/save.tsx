import { Redirect, useRouter } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ActivityIndicator, StyleSheet, View } from 'react-native';

import { pickText } from '@/features/appConfig/survey';
import { DevConfigWarning, GoogleButton } from '@/features/auth/components';
import { authErrorMessage } from '@/features/auth/errors';
import { AuthIcon } from '@/features/auth/icons';
import { CodeStep, EmailStep, NotInvitedStep } from '@/features/auth/SignInSteps';
import { useEmailOtpFlow } from '@/features/auth/useEmailOtpFlow';
import { useGoogleSignIn } from '@/features/auth/useGoogleSignIn';
import { useFormat } from '@/features/coach/lib/format';
import { SurveyIncompleteError, useFinishSurvey } from '@/features/onboarding/api';
import { SurveyFrame } from '@/features/onboarding/components';
import { signedKg } from '@/features/onboarding/format';
import { useSurvey, useSurveyNav } from '@/features/onboarding/hooks';
import {
  choiceOf,
  draftOf,
  effectiveStrictness,
  goalOf,
  isSurveyComplete,
  surveyTargets,
  useSurveyDraft,
  type SurveyMode,
} from '@/features/onboarding/store';
import { useOnboardingStatus } from '@/features/profile/api';
import { EMAIL_CODE_SIGN_IN, useAuth } from '@/lib/auth';
import { isSupabaseConfigured } from '@/lib/supabase';
import { Button, Card, Text, dialog, haptics, spacing, useTheme } from '@/ui';

/**
 * Save the plan (OnbSave.dc.html, board 81).
 * - Signed out: plan summary + Google, plus an email code with `EMAIL_CODE_SIGN_IN` (the same
 *   sign-in creates the account). Starting a sign-in sets `pendingSave` in the persisted draft; once
 *   signed in – here, or after the web Google redirect lands back via "/" – the plan is saved
 *   automatically.
 * - The account already has a plan: ask (dialog + inline) – use the new plan (saved as `redo`) or
 *   keep the current one (answers discarded).
 * - Signed in without a plan, or redo: "Save my plan".
 * survey/* is outside the auth guard, so after saving this screen goes to Today itself.
 */
export default function SurveySaveScreen() {
  const { t } = useTranslation(['onboarding', 'auth', 'common']);
  const { t: tAuth } = useTranslation(['auth', 'common']);
  const router = useRouter();
  const nav = useSurveyNav();
  const f = useFormat();
  const { colors } = useTheme();
  const { questions, version, s, today, lang, visible } = useSurvey();
  const { isSignedIn } = useAuth();
  const status = useOnboardingStatus();
  const finish = useFinishSurvey();
  const google = useGoogleSignIn();
  const flow = useEmailOtpFlow();
  const [step, setStep] = useState<'options' | 'email'>('options');
  const [finished, setFinished] = useState(false);
  const autoStarted = useRef(false);
  const asked = useRef(false);

  const complete = isSurveyComplete(questions, s, today);
  const onboarded = isSignedIn && status.completed;
  const ready = isSignedIn && status.ready;
  // The signed-in account already has a plan but the answers are a first-time survey.
  const needsChoice = ready && onboarded && s.mode === 'onboarding';
  const saveMode: SurveyMode = s.mode === 'redo' || onboarded ? 'redo' : 'onboarding';

  const save = (mode: SurveyMode) => {
    if (finish.isPending) return;
    finish.mutate(
      { draft: draftOf(useSurveyDraft.getState()), questions, surveyVersion: version, mode },
      {
        onSuccess: async (res) => {
          haptics.success();
          if (res.strictnessKept) {
            await dialog.notify({ title: t('onboarding:save.strictnessKept.title'), message: t('onboarding:save.strictnessKept.message') });
          }
          setFinished(true);
        },
        onError: () => haptics.error(),
      }
    );
  };
  const keepCurrent = () => setFinished(true);
  const markPending = () => useSurveyDraft.getState().update({ pendingSave: true });

  // Signed in after starting a sign-in here (or back from Google): save without another tap.
  useEffect(() => {
    if (finished || !s.pendingSave || !ready || !complete) return;
    if (needsChoice) {
      if (asked.current) return;
      asked.current = true;
      void dialog
        .choose<'new' | 'keep'>({
          title: t('onboarding:save.existing.title'),
          message: t('onboarding:save.existing.body'),
          options: [
            { label: t('onboarding:save.existing.useNew'), value: 'new' },
            { label: t('onboarding:save.existing.keep'), value: 'keep' },
          ],
          cancelLabel: t('common:actions.cancel'),
          presentation: 'alert',
        })
        .then((choice) => {
          if (choice === 'new') save('redo');
          else if (choice === 'keep') keepCurrent();
        });
      return;
    }
    if (autoStarted.current) return;
    autoStarted.current = true;
    save(saveMode);
  });

  // Saved (or the current plan kept): open Today once the tabs guard is open, then drop the draft.
  useEffect(() => {
    if (!finished || !onboarded) return;
    if (router.canDismiss()) router.dismissAll();
    router.replace('/today');
    useSurveyDraft.getState().reset();
  }, [finished, onboarded, router]);

  if (finished) return <Waiting label={t('onboarding:save.done')} />;

  const { result } = surveyTargets(questions, s, today);
  const goal = goalOf(s);
  if (!complete || !result || !goal) return <Redirect href="/survey" />;

  // --- summary -------------------------------------------------------------------------------
  const option = (key: string, value: string | null) => {
    const o = visible.find((q) => q.key === key)?.options.find((x) => x.key === value);
    return o ? pickText(o.label, lang) : null;
  };
  const kcal = f.num(result.targets.kcal);
  const summary = [
    option('goal', goal) ?? goal,
    goal !== 'maintain' ? t('onboarding:units.kgPerWeek', { value: signedKg(result.explanation.plannedKgPerWeek, f, 2) }) : null,
    visible.some((q) => q.key === 'coach')
      ? t('onboarding:save.coachPart', { level: option('coach', effectiveStrictness(visible, s)) ?? choiceOf(s, 'coach') })
      : null,
  ]
    .filter(Boolean)
    .join(' · ');
  const summaryCard = (
    <Card style={styles.summary}>
      <Text variant="footnote" color="secondary">
        {t('onboarding:save.summaryTitle')}
      </Text>
      <Text variant="subheadline" weight="600">
        {summary}
      </Text>
      <View style={styles.kcalRow}>
        <Text variant="metricLarge" color="tint">
          {kcal}
        </Text>
        <Text variant="subheadline" color="secondary">
          {t('onboarding:save.kcalPerDay')}
        </Text>
      </View>
    </Card>
  );
  const errorText =
    finish.error instanceof SurveyIncompleteError ? t('onboarding:save.errorIncomplete') : finish.isError ? t('onboarding:save.error') : null;

  // --- signed in -----------------------------------------------------------------------------
  if (isSignedIn) {
    if (!status.ready) return <Waiting label={t('onboarding:save.checking')} />;
    return (
      <SurveyFrame
        onBack={() => nav.back('/survey/plan')}
        backLabel={t('onboarding:save.backToPlan')}
        footer={
          needsChoice ? (
            <>
              <Button title={t('onboarding:save.existing.useNew')} loading={finish.isPending} onPress={() => save('redo')} />
              <Button title={t('onboarding:save.existing.keep')} variant="gray" disabled={finish.isPending} onPress={keepCurrent} />
            </>
          ) : (
            <Button
              title={finish.isError ? t('common:actions.retry') : t('onboarding:save.saveButton')}
              loading={finish.isPending}
              onPress={() => save(saveMode)}
            />
          )
        }>
        {summaryCard}
        <View style={styles.titleBlock}>
          <Text variant="title" accessibilityRole="header" style={styles.title}>
            {needsChoice
              ? t('onboarding:save.existing.title')
              : saveMode === 'redo'
                ? t('onboarding:save.redoTitle')
                : t('onboarding:save.signedInTitle')}
          </Text>
          <Text variant="body" color="secondary">
            {needsChoice
              ? t('onboarding:save.existing.body')
              : saveMode === 'redo'
                ? t('onboarding:save.redoBody')
                : t('onboarding:save.signedInBody')}
          </Text>
          {needsChoice ? (
            <Text variant="footnote" color="secondary">
              {t('onboarding:save.existing.keepNote')}
            </Text>
          ) : null}
        </View>
        {finish.isPending ? (
          <View style={styles.inline} accessibilityLiveRegion="polite">
            <ActivityIndicator color={colors.tint} />
            <Text variant="subheadline" color="secondary">
              {t('onboarding:save.saving')}
            </Text>
          </View>
        ) : null}
        {errorText ? (
          <Text variant="footnote" color="destructive" accessibilityRole="alert">
            {errorText}
          </Text>
        ) : null}
      </SurveyFrame>
    );
  }

  // --- signed out: email code (screen 64 steps, inline) ------------------------------------------
  if (step === 'email') {
    const inCode = flow.step === 'code' || flow.step === 'notInvited';
    return (
      <SurveyFrame
        onBack={() => (inCode ? flow.toEmail() : setStep('options'))}
        backLabel={inCode ? t('auth:signIn.backToEmail') : t('onboarding:save.backToOptions')}>
        {flow.step === 'code' ? <CodeStep flow={flow} /> : null}
        {flow.step === 'notInvited' ? <NotInvitedStep flow={flow} /> : null}
        {flow.step === 'email' || flow.step === 'install' ? (
          // The install hint is skipped here: installing now would lose the answers (separate storage).
          <EmailStep
            flow={flow}
            google={{
              ...google,
              start: () => {
                markPending();
                google.start();
              },
            }}
          />
        ) : null}
      </SurveyFrame>
    );
  }

  // --- signed out: options ---------------------------------------------------------------------
  const bullets = [
    { key: 'keep', text: t('onboarding:save.bullets.keep', { kcal }) },
    { key: 'devices', text: t('onboarding:save.bullets.devices') },
    { key: 'delete', text: t('onboarding:save.bullets.delete') },
  ];
  return (
    <SurveyFrame
      onBack={() => nav.back('/survey/plan')}
      backLabel={t('onboarding:save.backToPlan')}
      footer={
        <>
          {google.available || !EMAIL_CODE_SIGN_IN ? (
            <GoogleButton
              title={t('onboarding:save.google')}
              loading={google.loading}
              disabled={!isSupabaseConfigured}
              onPress={() => {
                markPending();
                google.start();
              }}
            />
          ) : null}
          {EMAIL_CODE_SIGN_IN ? (
            <Button
              title={t('onboarding:save.email')}
              variant={google.available ? 'gray' : 'filled'}
              disabled={!isSupabaseConfigured}
              onPress={() => {
                markPending();
                setStep('email');
              }}
            />
          ) : null}
          {google.error ? (
            <Text variant="footnote" color="destructive" align="center">
              {authErrorMessage(google.error, tAuth)}
            </Text>
          ) : null}
          <Text variant="caption" color="secondary" align="center">
            {t('onboarding:save.legal')}
          </Text>
        </>
      }>
      {summaryCard}
      <View style={styles.titleBlock}>
        <Text variant="title" accessibilityRole="header" style={styles.title}>
          {t('onboarding:save.title')}
        </Text>
        <Text variant="body" color="secondary">
          {t('onboarding:save.body')}
        </Text>
      </View>
      <Card padding={0}>
        {bullets.map((b, i) => (
          <View
            key={b.key}
            style={[styles.bullet, i > 0 ? { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.separator } : null]}>
            <AuthIcon name="check" color={colors.tint} />
            <Text variant="subheadline" style={styles.flex}>
              {b.text}
            </Text>
          </View>
        ))}
      </Card>
      <Text variant="footnote" color="secondary">
        {t('onboarding:save.existingHint')}
      </Text>
      <DevConfigWarning />
    </SurveyFrame>
  );
}

function Waiting({ label }: { label: string }) {
  const { colors } = useTheme();
  return (
    <View
      style={[styles.center, { backgroundColor: colors.background }]}
      accessibilityRole="progressbar"
      accessibilityLabel={label}>
      <ActivityIndicator color={colors.tint} />
      <Text variant="subheadline" color="secondary">
        {label}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: spacing.md },
  summary: { gap: spacing.xs },
  kcalRow: { flexDirection: 'row', alignItems: 'baseline', gap: spacing.sm },
  titleBlock: { gap: spacing.sm },
  title: { fontSize: 28, lineHeight: 34 },
  inline: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  bullet: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, paddingHorizontal: spacing.lg, paddingVertical: spacing.md },
  flex: { flex: 1 },
});
