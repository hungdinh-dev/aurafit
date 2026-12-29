import { Redirect, useLocalSearchParams, type Href } from 'expo-router';
import { useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { pickText } from '@/features/appConfig/survey';
import {
  AboutBody,
  CoachBody,
  GoalBody,
  MultiBody,
  PaceBody,
  SingleBody,
  SizeBody,
  SurveyFrame,
  TargetBody,
  TrainingBody,
} from '@/features/onboarding/components';
import { useSurvey, useSurveyNav } from '@/features/onboarding/hooks';
import {
  defaultsFor,
  draftOf,
  isValueValid,
  neighbours,
  sectionProgress,
  useSurveyDraft,
} from '@/features/onboarding/store';
import { Button, Text, haptics, spacing } from '@/ui';

/**
 * One survey question by key (OnbFocus … OnbCoach, boards Q1–Q10 + admin custom questions).
 * Answers are written to the draft as they change; "Continue" marks the question done and goes to
 * the next visible one (goal = maintain hides target and pace), the last one to the build screen.
 */
export default function SurveyQuestionScreen() {
  const { key } = useLocalSearchParams<{ key: string }>();
  const { t } = useTranslation('onboarding');
  const { questions, s, today, lang, visible } = useSurvey();
  const nav = useSurveyNav();
  const q = visible.find((x) => x.key === key) ?? null;

  // What the screen shows is in the draft from the start (defaults when nothing is saved yet).
  useEffect(() => {
    if (!q) return;
    const store = useSurveyDraft.getState();
    const patch = defaultsFor(q, draftOf(store), today);
    if (patch) store.update(patch);
  }, [q, today]);

  // Unknown or hidden question (goal changed, admin turned it off): back to the resume point.
  if (!q) return <Redirect href="/survey" />;

  const nb = neighbours(questions, s, q.key);
  const prevHref = nb.prev ? (`/survey/${nb.prev}` as const) : null;
  const draft = draftOf(s);
  // The target screen's "Continue" always means "use the number shown" (not the earlier skip).
  const valid = isValueValid(q, q.kind === 'number' ? { ...draft, targetSkipped: false } : draft, today);
  const isLast = nb.next == null;

  const goNext = () => {
    haptics.light();
    const next = neighbours(questions, useSurveyDraft.getState(), q.key).next;
    nav.push(next ? `/survey/${next}` : '/survey/build');
  };
  const onContinue = () => {
    const store = useSurveyDraft.getState();
    if (q.kind === 'number') store.update({ targetSkipped: false });
    store.markDone(q.key);
    goNext();
  };
  const onSkipTarget = () => {
    const store = useSurveyDraft.getState();
    store.update({ targetSkipped: true });
    store.markDone(q.key);
    goNext();
  };

  const blockedLabel =
    q.key === 'goal' && draft.choices.goal === 'recomp'
      ? t('goal.pickExperience')
      : q.kind === 'about'
      ? t('about.pickSex')
      : q.kind === 'size'
        ? t('size.fix')
        : q.kind === 'number'
          ? t('target.fix')
          : q.kind === 'training'
            ? t('training.need')
            : t('survey.pickOne');
  const subtitle = pickText(q.subtitle, lang);
  const props = { q, s, today };

  return (
    <SurveyFrame
      onBack={nav.canLeave(!!prevHref) ? () => nav.back(prevHref) : undefined}
      progress={{ sections: sectionProgress(visible, q.key), current: nb.index + 1, total: nb.total }}
      footer={
        <Button
          title={valid ? (isLast ? t('survey.seePlan') : t('survey.continue')) : blockedLabel}
          variant={valid ? 'filled' : 'gray'}
          disabled={!valid}
          onPress={onContinue}
        />
      }>
      <View style={styles.titleBlock}>
        <Text variant="title" accessibilityRole="header" style={styles.title}>
          {pickText(q.title, lang)}
        </Text>
        {subtitle ? (
          <Text variant="body" color="secondary">
            {subtitle}
          </Text>
        ) : null}
      </View>
      {q.kind === 'multi' ? <MultiBody {...props} /> : null}
      {q.kind === 'single' && q.key === 'goal' ? <GoalBody {...props} /> : null}
      {q.kind === 'single' && q.key === 'pace' ? (
        <PaceBody {...props} all={questions} onOpenPlan={() => nav.push('/plan/details?from=survey' as Href)} />
      ) : null}
      {q.kind === 'single' && q.key !== 'pace' && q.key !== 'goal' ? <SingleBody {...props} /> : null}
      {q.kind === 'about' ? <AboutBody {...props} /> : null}
      {q.kind === 'size' ? <SizeBody {...props} /> : null}
      {q.kind === 'number' ? <TargetBody {...props} onSkip={onSkipTarget} /> : null}
      {q.kind === 'training' ? <TrainingBody {...props} /> : null}
      {q.kind === 'coach' ? <CoachBody {...props} /> : null}
    </SurveyFrame>
  );
}

const styles = StyleSheet.create({
  titleBlock: { gap: spacing.sm },
  title: { fontSize: 28, lineHeight: 34 },
});
