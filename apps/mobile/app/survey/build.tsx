import { Redirect, useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { useFormat } from '@/features/coach/lib/format';
import { SurveyFrame } from '@/features/onboarding/components';
import { useSurvey, useSurveyNav } from '@/features/onboarding/hooks';
import { weekOneTasks } from '@/features/onboarding/plan';
import {
  choiceOf,
  choicesOf,
  effectiveFreeDays,
  isSurveyComplete,
  surveyTargets,
  visibleFor,
} from '@/features/onboarding/store';
import { Button, Card, ProgressRing, SymbolIcon, Text, spacing, useReducedMotion, useTheme } from '@/ui';

const STEP_MS = 110;
const STEP_PCT = 4;

/**
 * "Đang lập kế hoạch" (OnbBuild.dc.html, board 80): a short checklist that fills while the plan's
 * numbers appear, then "See my plan". Every value is computed from the answers (core formulas).
 * Reduce Motion: shown complete at once.
 */
export default function SurveyBuildScreen() {
  const { t } = useTranslation('onboarding');
  const { colors } = useTheme();
  const router = useRouter();
  const nav = useSurveyNav();
  const f = useFormat();
  const reduced = useReducedMotion();
  const { questions, s, today, visible } = useSurvey();
  const complete = isSurveyComplete(questions, s, today);
  const [pct, setPct] = useState(0);

  useEffect(() => {
    if (!complete || reduced) return;
    const id = setInterval(() => setPct((p) => Math.min(100, p + STEP_PCT)), STEP_MS);
    return () => clearInterval(id);
  }, [complete, reduced]);

  const { result } = surveyTargets(questions, s, today);
  if (!complete || !result) return <Redirect href="/survey" />;

  const shown = reduced ? 100 : pct;
  const done = shown >= 100;
  const trainingKinds = choicesOf(s, 'training');
  const days = trainingKinds.includes('none') ? [] : s.trainingDays;
  const focusCount = choicesOf(s, 'focus').length;
  const tasks = weekOneTasks({
    obstacle: choiceOf(s, 'obstacle'),
    trainingKinds,
    trainingDays: s.trainingDays,
    freeDaysPerWeek: effectiveFreeDays(visibleFor(questions, s), s),
    today,
  });
  const steps = [
    { key: 'bmr', label: t('build.steps.bmr'), value: t('build.values.kcal', { kcal: f.num(result.explanation.bmrKcal) }) },
    {
      key: 'targets',
      label: t('build.steps.targets'),
      value: t('build.values.targets', { kcal: f.num(result.targets.kcal), protein: f.num(result.targets.protein_g) }),
    },
    {
      key: 'schedule',
      label: t('build.steps.schedule'),
      value: days.length ? days.map((d) => t(`training.dayShort.${d as 1 | 2 | 3 | 4 | 5 | 6 | 7}`)).join(' · ') : t('build.values.anyDays'),
    },
    ...(visible.some((q) => q.key === 'focus') && focusCount > 0
      ? [{ key: 'pillars', label: t('build.steps.pillars'), value: t('build.values.pillars', { count: focusCount }) }]
      : []),
    { key: 'week1', label: t('build.steps.week1'), value: t('build.values.tasks', { count: tasks.length }) },
  ];

  return (
    <SurveyFrame
      onBack={() => nav.back(visible.length ? `/survey/${visible[visible.length - 1]!.key}` : null)}
      footer={
        done ? <Button title={t('build.cta')} onPress={() => router.replace('/survey/plan')} /> : null
      }>
      <View style={styles.hero}>
        <ProgressRing
          progress={shown / 100}
          size={148}
          strokeWidth={12}
          accessibilityLabel={t('build.a11y', { pct: shown })}>
          {/* 40 pt: "100%" at metricLarge (52) touched the ring. */}
          <Text variant="metricLarge" style={styles.pct}>
            {t('build.pct', { pct: shown })}
          </Text>
        </ProgressRing>
        <Text variant="title" align="center" accessibilityRole="header" accessibilityLiveRegion="polite">
          {done ? t('build.done') : t('build.title')}
        </Text>
      </View>
      <Card padding={0}>
        {steps.map((step, i) => {
          const at = ((i + 1) / steps.length) * 100;
          const stepDone = shown >= at;
          const active = !stepDone && shown >= at - 100 / steps.length;
          return (
            <View
              key={step.key}
              style={[styles.row, i > 0 ? { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.separator } : null]}>
              {stepDone ? (
                <SymbolIcon name="checkmark.circle.fill" size={22} color="tint" />
              ) : (
                <View style={[styles.pending, { borderColor: active ? colors.tint : colors.tertiaryLabel }]} />
              )}
              <Text variant="body" color={stepDone || active ? 'label' : 'secondary'} style={styles.flex}>
                {step.label}
              </Text>
              {stepDone ? (
                <Text variant="subheadline" weight="600">
                  {step.value}
                </Text>
              ) : null}
            </View>
          );
        })}
      </Card>
    </SurveyFrame>
  );
}

const styles = StyleSheet.create({
  pct: { fontSize: 40, lineHeight: 46 },
  hero: { alignItems: 'center', gap: spacing.lg, paddingTop: spacing.xl },
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, minHeight: 52, paddingHorizontal: spacing.lg },
  pending: { width: 22, height: 22, borderRadius: 11, borderWidth: 2 },
  flex: { flex: 1 },
});
