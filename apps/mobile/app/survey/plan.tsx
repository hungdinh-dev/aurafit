import { coach, health, nutrition } from '@aurafit/core';
import { Redirect } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { pickText } from '@/features/appConfig/survey';
import { useFormat } from '@/features/coach/lib/format';
import {
  BalanceWheel,
  DayDots,
  IconRow,
  MacroBar,
  PhaseRow,
  StepBadge,
  SurveyFrame,
  optionSymbol,
} from '@/features/onboarding/components';
import { formatLocalDate, signedKg } from '@/features/onboarding/format';
import { useSurvey, useSurveyNav } from '@/features/onboarding/hooks';
import { PLAN_WEEKS, obstacleOf, planRange, weekOneTasks, type WeekOneTask } from '@/features/onboarding/plan';
import {
  NO_TRAINING,
  choiceOf,
  choicesOf,
  effectiveFreeDays,
  effectiveStrictness,
  effectiveTargetKg,
  goalOf,
  isSurveyComplete,
  surveyTargets,
} from '@/features/onboarding/store';
import { Button, Card, Text, spacing, useTheme, type SFSymbol } from '@/ui';

type Day = 1 | 2 | 3 | 4 | 5 | 6 | 7;
const WEEK: readonly Day[] = [1, 2, 3, 4, 5, 6, 7];

const TOOLS: readonly { key: 'photo' | 'program' | 'recovery' | 'tasks' | 'coach'; symbol: SFSymbol }[] = [
  { key: 'photo', symbol: 'camera.fill' },
  { key: 'program', symbol: 'dumbbell.fill' },
  { key: 'recovery', symbol: 'figure.arms.open' },
  { key: 'tasks', symbol: 'checkmark.seal.fill' },
  { key: 'coach', symbol: 'person.fill' },
];

/**
 * The 12-week plan (OnbPlan.dc.html, board 89), built only from the answers and core formulas:
 * priorities (no invented scores), daily targets, goal date, what each answer changed, roadmap,
 * week-1 tasks and the tools. "Save my plan" → save (sign in / create the account).
 */
export default function SurveyPlanScreen() {
  const { t } = useTranslation('onboarding');
  const { colors } = useTheme();
  const f = useFormat();
  const nav = useSurveyNav();
  const { questions, s, today, lang, visible } = useSurvey();
  const { result } = surveyTargets(questions, s, today);
  const goal = goalOf(s);
  if (!isSurveyComplete(questions, s, today) || !result || !goal || s.weightKg == null) return <Redirect href="/survey" />;

  const { targets, explanation: e } = result;
  const range = planRange(today);
  const shown = (key: string) => visible.find((q) => q.key === key) ?? null;
  const optionText = (key: string, value: string | null) => {
    const o = shown(key)?.options.find((x) => x.key === value);
    return o ? { label: pickText(o.label, lang), hint: pickText(o.hint, lang) } : null;
  };
  const target = effectiveTargetKg(visible, s, today);
  const strictness = effectiveStrictness(visible, s);
  const freeDays = effectiveFreeDays(visible, s);
  const rules = coach.rulesFor(strictness);
  // Same rate as the pace question (Q9) unless the calorie floor really slows it down: kcal rounding
  // alone would move the goal date by a day between the two screens.
  const rate = Math.abs(e.effectiveKgPerWeek - e.plannedKgPerWeek) < 0.05 ? e.plannedKgPerWeek : e.effectiveKgPerWeek;
  const eta =
    target != null
      ? nutrition.projectGoalDate({ fromDate: today, currentWeightKg: s.weightKg, targetWeightKg: target, plannedKgPerWeek: rate })
      : null;
  const dayShort = (d: number) => t(`training.dayShort.${d as Day}`);
  const dayLabels = WEEK.map((d) => dayShort(d));

  // Q1 priorities
  const focusQ = shown('focus');
  const picks = choicesOf(s, 'focus');
  const pickedItems = picks.map((k) => ({ key: k, ...(optionText('focus', k) ?? { label: k, hint: '' }) }));
  const priorityList = pickedItems.map((x) => x.label).join(', ');

  // Q8 / Q3
  const kinds = choicesOf(s, 'training');
  const trains = kinds.length > 0 && !kinds.includes(NO_TRAINING);
  const obstacleKey = choiceOf(s, 'obstacle');
  const obstacle = obstacleOf(obstacleKey);
  const tasks = weekOneTasks({ obstacle: obstacleKey, trainingKinds: kinds, trainingDays: s.trainingDays, freeDaysPerWeek: freeDays, today });

  const goalLabel = optionText('goal', goal)?.label ?? goal;
  const built: { key: string; k: string; v: string; effect: string }[] = [];
  if (focusQ && pickedItems.length) built.push({ key: 'focus', k: t('plan.built.labels.focus'), v: priorityList, effect: t('plan.built.effects.focus') });
  built.push({
    key: 'goal',
    k: t('plan.built.labels.goal'),
    v: target != null ? t('plan.built.goalValue', { goal: goalLabel, from: f.num(s.weightKg, 1), to: f.num(target, 1) }) : goalLabel,
    effect:
      goal === 'maintain'
        ? t('plan.built.effects.maintain', { tdee: f.num(e.tdeeKcal), gkg: f.num(e.proteinGPerKg, 1) })
        : t(goal === 'lose_fat' ? 'plan.built.effects.lose' : 'plan.built.effects.gain', {
            kcal: f.num(Math.abs(e.effectiveDailyDeltaKcal)),
            gkg: f.num(e.proteinGPerKg, 1),
          }),
  });
  const obstacleText = shown('obstacle') ? optionText('obstacle', obstacleKey) : null;
  if (obstacleText) built.push({ key: 'obstacle', k: t('plan.built.labels.obstacle'), v: obstacleText.label, effect: obstacleText.hint });
  if (shown('training') && kinds.length) {
    const kindLabels = kinds.map((k) => optionText('training', k)?.label ?? k).join(', ');
    built.push({
      key: 'training',
      k: t('plan.built.labels.training'),
      v: trains ? t('plan.built.trainingValue', { days: s.trainingDays.map(dayShort).join(' · '), kinds: kindLabels }) : kindLabels,
      effect: trains ? t('plan.built.effects.training', { count: s.trainingDays.length }) : t('plan.built.effects.trainingNone'),
    });
  }
  if (shown('coach')) {
    built.push({
      key: 'coach',
      k: t('plan.built.labels.coach'),
      v: t('plan.built.coachValue', { level: optionText('coach', strictness)?.label ?? strictness, count: freeDays }),
      effect: t('plan.built.effects.coach', { pct: Math.round(rules.kcalTolerance * 100), pass: rules.passThreshold }),
    });
  }

  const weightLine =
    goal === 'maintain'
      ? t('plan.weight.maintain', { weight: f.num(s.weightKg, 1) })
      : target == null
        ? t('plan.weight.noTarget', { rate: signedKg(rate, f, 2) })
        : eta?.status === 'on_track' && eta.date
          ? t('plan.weight.toTarget', {
              from: f.num(s.weightKg, 1),
              to: f.num(target, 1),
              date: formatLocalDate(eta.date, f.locale),
              rate: signedKg(rate, f, 2),
            })
          : t('plan.weight.noDate', { from: f.num(s.weightKg, 1), to: f.num(target, 1), rate: signedKg(rate, f, 2) });

  const waterMl = health.waterTargetMl({ weightKg: s.weightKg });
  const taskFreq = (task: WeekOneTask) => {
    switch (task.freq) {
      case 'today':
        return t('plan.freq.today');
      case 'sessions':
        return t('plan.freq.sessions', { count: task.count ?? 0 });
      case 'daily':
        return t('plan.freq.daily');
      case 'fiveOfSeven':
        return t('plan.freq.fiveOfSeven');
      case 'days':
        return t('plan.freq.days', { count: task.count ?? task.days.length });
      case 'whenNeeded':
        return t('plan.freq.whenNeeded');
    }
  };

  return (
    <SurveyFrame
      onBack={() => nav.back(visible.length ? `/survey/${visible[visible.length - 1]!.key}` : null)}
      headerRight={
        <Button
          title={t('plan.edit')}
          variant="plain"
          size="small"
          onPress={() => visible[0] && nav.push(`/survey/${visible[0].key}`)}
        />
      }
      footer={<Button title={t('plan.cta')} onPress={() => nav.push('/survey/save')} />}>
      <View style={styles.titleBlock}>
        <Text variant="footnote" color="secondary">
          {t('plan.range', {
            start: formatLocalDate(range.start, f.locale),
            end: formatLocalDate(range.end, f.locale),
            count: PLAN_WEEKS,
          })}
        </Text>
        <Text variant="largeTitle" accessibilityRole="header">
          {t('plan.title')}
        </Text>
        <Text variant="body" color="secondary">
          {t('plan.intro')}
        </Text>
      </View>

      {focusQ && pickedItems.length ? (
        <Card style={styles.card}>
          <Text variant="headline" accessibilityRole="header">
            {t('plan.balance.title')}
          </Text>
          <View style={styles.wheelRow} accessible accessibilityLabel={t('plan.balance.a11y', { list: priorityList })}>
            <BalanceWheel
              count={focusQ.options.length}
              picked={picks.map((k) => focusQ.options.findIndex((o) => o.key === k)).filter((i) => i >= 0)}
            />
            <View style={styles.flexGap}>
              {pickedItems.map((item, i) => (
                <View key={item.key} style={styles.legendRow}>
                  <StepBadge n={i + 1} />
                  <Text variant="subheadline" weight="600" style={styles.flex}>
                    {item.label}
                  </Text>
                </View>
              ))}
            </View>
          </View>
          {pickedItems.map((item) =>
            item.hint ? (
              <IconRow key={item.key} symbol={optionSymbol('focus', item.key)} title={item.label} desc={item.hint} border />
            ) : null
          )}
          <Text variant="footnote" color="secondary">
            {t('plan.balance.note')}
          </Text>
        </Card>
      ) : null}

      <Card style={styles.card}>
        <Text variant="headline" accessibilityRole="header">
          {t('plan.daily.title')}
        </Text>
        <Text variant="metricLarge" color="tint">
          {t('plan.daily.kcal', { kcal: f.num(targets.kcal) })}
        </Text>
        <MacroBar protein={targets.protein_g} carb={targets.carb_g} fat={targets.fat_g} />
        <View style={styles.macros}>
          {(
            [
              ['protein', targets.protein_g, colors.data.protein],
              ['carb', targets.carb_g, colors.data.carb],
              ['fat', targets.fat_g, colors.data.fat],
            ] as const
          ).map(([key, g, color]) => (
            <View key={key} style={styles.macro}>
              <Text variant="caption" color="secondary">
                {t(`plan.daily.${key}`)}
              </Text>
              <Text variant="headline" color={color}>
                {t('plan.daily.grams', { g: f.num(g) })}
              </Text>
            </View>
          ))}
        </View>
        {e.floorApplied ? (
          <Text variant="footnote" color="warning">
            {t('plan.daily.floor', { kcal: f.num(e.floorKcal) })}
          </Text>
        ) : null}
        <View style={[styles.dailyRow, { borderTopColor: colors.separator }]}>
          <Text variant="body" style={styles.flex}>
            {t('plan.daily.water')}
          </Text>
          <View style={styles.right}>
            <Text variant="body" weight="600">
              {t('plan.daily.waterValue', { liters: f.liters(waterMl) })}
            </Text>
            <Text variant="caption" color="secondary">
              {t('plan.daily.waterWhy', { ml: health.WATER_ML_PER_KG })}
            </Text>
          </View>
        </View>
        <View style={[styles.dailyRow, { borderTopColor: colors.separator }]}>
          <Text variant="body" style={styles.flex}>
            {t('plan.daily.sugar')}
          </Text>
          <View style={styles.right}>
            <Text variant="body" weight="600">
              {t('plan.daily.sugarValue', { g: f.num(targets.sugar_g) })}
            </Text>
            <Text variant="caption" color="secondary">
              {t('plan.daily.sugarWhy')}
            </Text>
          </View>
        </View>
      </Card>

      <Card style={styles.card}>
        <Text variant="headline" accessibilityRole="header">
          {t('plan.weight.title')}
        </Text>
        <Text variant="body">{weightLine}</Text>
        {goal !== 'maintain' ? (
          <Text variant="footnote" color="secondary">
            {t('plan.weight.note')}
          </Text>
        ) : null}
      </Card>

      <View style={styles.section}>
        <View style={styles.sectionHead}>
          <Text variant="title" accessibilityRole="header">
            {t('plan.built.title')}
          </Text>
          <Text variant="subheadline" color="secondary">
            {t('plan.built.subtitle')}
          </Text>
        </View>
        <Card padding={0}>
          {built.map((b, i) => (
            <View
              key={b.key}
              style={[styles.builtRow, i > 0 ? { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.separator } : null]}>
              <StepBadge n={i + 1} />
              <View style={styles.flexGap}>
                <Text variant="footnote" color="secondary">
                  {b.k}
                </Text>
                <Text variant="body" weight="600">
                  {b.v}
                </Text>
                {b.effect ? (
                  <Text variant="subheadline" color="tint">
                    {t('plan.built.effect', { effect: b.effect })}
                  </Text>
                ) : null}
              </View>
            </View>
          ))}
        </Card>
      </View>

      <View style={styles.section}>
        <Text variant="title" accessibilityRole="header">
          {t('plan.roadmap.title')}
        </Text>
        <Card>
          {(['p1', 'p2', 'p3'] as const).map((p, i) => (
            <PhaseRow
              key={p}
              when={i === 0 ? t('plan.roadmap.now', { when: t(`plan.roadmap.${p}.when`) }) : t(`plan.roadmap.${p}.when`)}
              title={t(`plan.roadmap.${p}.title`)}
              desc={
                p === 'p3' && target != null
                  ? t('plan.roadmap.p3.descTarget', { target: f.num(target, 1) })
                  : t(`plan.roadmap.${p}.desc`)
              }
              now={i === 0}
              last={i === 2}
            />
          ))}
        </Card>
      </View>

      <View style={styles.section}>
        <View style={styles.sectionHead}>
          <Text variant="title" accessibilityRole="header">
            {t('plan.week1.title', { count: tasks.length })}
          </Text>
          <Text variant="subheadline" color="secondary">
            {t(`plan.week1.why.${obstacle}`)}
          </Text>
        </View>
        {tasks.map((task) => (
          <Card key={task.id} style={styles.task}>
            <View style={styles.taskHead}>
              <Text variant="headline" style={styles.flex}>
                {t(`plan.tasks.${task.id}.title`, { protein: f.num(targets.protein_g) })}
              </Text>
              <Text variant="subheadline" weight="600" color="tint">
                {taskFreq(task)}
              </Text>
            </View>
            <Text variant="footnote" color="secondary">
              {t(`plan.tasks.${task.id}.desc`)}
            </Text>
            {task.days.length ? (
              <View accessible accessibilityLabel={t('plan.week1.days', { days: task.days.map((d) => t(`training.dayLong.${d as Day}`)).join(', ') })}>
                <DayDots days={task.days} labels={dayLabels} />
              </View>
            ) : (
              <Text variant="caption" color="secondary">
                {t('plan.week1.anyDays')}
              </Text>
            )}
          </Card>
        ))}
      </View>

      <View style={styles.section}>
        <Text variant="title" accessibilityRole="header">
          {t('plan.tools.title')}
        </Text>
        <Card padding={0} style={styles.tools}>
          {TOOLS.map((tool, i) => (
            <IconRow
              key={tool.key}
              symbol={tool.symbol}
              title={t(`plan.tools.${tool.key}.title`)}
              desc={t(`plan.tools.${tool.key}.desc`)}
              border={i > 0}
            />
          ))}
        </Card>
      </View>

      <Text variant="footnote" color="secondary" style={styles.footer}>
        {t('plan.footer')}
      </Text>
    </SurveyFrame>
  );
}

const styles = StyleSheet.create({
  titleBlock: { gap: spacing.sm },
  card: { gap: spacing.md },
  section: { gap: spacing.md },
  sectionHead: { gap: spacing.xs },
  flex: { flex: 1 },
  flexGap: { flex: 1, gap: spacing.xs },
  wheelRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.lg },
  legendRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  macros: { flexDirection: 'row', gap: spacing.md },
  macro: { flex: 1, gap: 2 },
  dailyRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    paddingTop: spacing.md,
    borderTopWidth: StyleSheet.hairlineWidth,
  },
  right: { alignItems: 'flex-end' },
  builtRow: { flexDirection: 'row', alignItems: 'flex-start', gap: spacing.md, padding: spacing.lg },
  task: { gap: spacing.sm },
  taskHead: { flexDirection: 'row', alignItems: 'baseline', gap: spacing.sm },
  tools: { paddingHorizontal: spacing.lg },
  footer: { paddingHorizontal: spacing.xs },
});
