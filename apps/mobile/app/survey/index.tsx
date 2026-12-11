import { Redirect, useLocalSearchParams } from 'expo-router';
import { useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import { ActivityIndicator, StyleSheet, View } from 'react-native';

import { useCoachSettings } from '@/features/coach/api';
import { useLatestWeightKg } from '@/features/health/cardio';
import { useCurrentGoal } from '@/features/nutrition/api';
import { useLastSurveyAnswers } from '@/features/onboarding/api';
import { useSurvey } from '@/features/onboarding/hooks';
import { redoPrefill } from '@/features/onboarding/prefill';
import { resumeHref, useSurveyDraft } from '@/features/onboarding/store';
import { useMyProfile, useOnboardingStatus } from '@/features/profile/api';
import { useAuth } from '@/lib/auth';
import { Text, spacing, useTheme } from '@/ui';

/**
 * `/survey` – resume point of the survey: the first unanswered visible question, or the save
 * screen when the draft is complete (e.g. back from the Google redirect). `?mode=redo` (Settings →
 * redo my plan, signed in and onboarded) starts a redo draft pre-filled from the account.
 */
export default function SurveyIndex() {
  const { t } = useTranslation('onboarding');
  const { colors } = useTheme();
  const params = useLocalSearchParams<{ mode?: string }>();
  const { user, isSignedIn } = useAuth();
  const status = useOnboardingStatus();
  const { questions, s, today } = useSurvey();

  const userId = user?.id ?? null;
  const wantRedo = params.mode === 'redo' && !!userId && status.completed;
  const needsRedoDraft = wantRedo && !(s.mode === 'redo' && s.userId === userId);
  // A redo draft only belongs to its account; anyone else starts a fresh onboarding draft.
  const staleRedo = s.mode === 'redo' && (!isSignedIn || s.userId !== userId);

  const profile = useMyProfile();
  const weight = useLatestWeightKg();
  const goal = useCurrentGoal();
  const coachSettings = useCoachSettings();
  const last = useLastSurveyAnswers(needsRedoDraft);
  const prefillReady = !profile.isLoading && !weight.isLoading && !goal.isLoading && !coachSettings.isLoading && !last.isLoading;

  useEffect(() => {
    const store = useSurveyDraft.getState();
    if (needsRedoDraft && userId && prefillReady) {
      store.startRedo(
        userId,
        redoPrefill({
          profile: profile.data ?? null,
          weightKg: weight.data ?? null,
          goal: goal.data ?? null,
          coach: coachSettings.data ?? null,
          lastAnswers: last.data ?? null,
        })
      );
    } else if (!needsRedoDraft && staleRedo) {
      store.reset();
    }
  }, [needsRedoDraft, staleRedo, userId, prefillReady, profile.data, weight.data, goal.data, coachSettings.data, last.data]);

  const waiting = needsRedoDraft || staleRedo || (isSignedIn && !status.ready);
  if (!waiting) return <Redirect href={resumeHref(questions, s, today)} />;

  return (
    <View
      style={[styles.center, { backgroundColor: colors.background }]}
      accessibilityRole="progressbar"
      accessibilityLabel={t('survey.loading')}>
      <ActivityIndicator color={colors.tint} />
      <Text variant="subheadline" color="secondary">
        {t('survey.loading')}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: spacing.md },
});
