import type { nutrition } from '@aurafit/core';
import { useTranslation } from 'react-i18next';
import { Pressable, StyleSheet, View } from 'react-native';

import { useFormat } from '@/features/coach/lib/format';
import {
  Card,
  LineIcon,
  MIN_TOUCH,
  ProgressBar,
  Skeleton,
  SkeletonGroup,
  SkeletonText,
  Stepper,
  SymbolIcon,
  Text,
  haptics,
  spacing,
  useTheme,
  type SFSymbol,
} from '@/ui';

import { WALK_INCLINE, WALK_SPEED, type WalkSetting } from '../move';

/**
 * "Mục tiêu vận động" card (Today, Train): the activity kcal the plan's TDEE counts on, what the
 * day has done (progress bar), and how to get there – the weights session (training days), the
 * step goal and a walk at the chosen incline / speed for the rest. Past days show the result only;
 * today also shows what is left in walk minutes and the incline / speed steppers.
 */
export function MoveTargetCard({
  target,
  trainingDay,
  steps,
  walk,
  onWalkChange,
  isToday,
  loading,
  onLogCardio,
}: {
  target: nutrition.MoveTarget | null;
  trainingDay: boolean;
  /** Steps counted that day, `null` when not tracked. */
  steps: number | null;
  walk: WalkSetting;
  onWalkChange: (next: WalkSetting) => void;
  isToday: boolean;
  loading: boolean;
  /** "Ghi cardio" (hidden when absent, e.g. signed-out preview). */
  onLogCardio?: () => void;
}) {
  const { t } = useTranslation('today');
  const { colors } = useTheme();
  const f = useFormat();
  const num = (v: number) => f.num(v);
  const speed = (v: number) => t('move.speedValue', { value: f.num(v, 1) });
  const incline = (v: number) => t('move.inclineValue', { value: num(v) });

  if (loading) {
    return (
      <Card style={styles.card}>
        <Text variant="title" accessibilityRole="header">
          {t('move.title')}
        </Text>
        <SkeletonGroup style={styles.gap}>
          <SkeletonText variant="metric" width={150} />
          <Skeleton height={8} radius={4} />
          <Skeleton height={132} radius={14} />
        </SkeletonGroup>
      </Card>
    );
  }

  if (!target) {
    return (
      <Card style={styles.card}>
        <Text variant="title" accessibilityRole="header">
          {t('move.title')}
        </Text>
        <Text variant="footnote" color="secondary">
          {t('move.noBody')}
        </Text>
      </Card>
    );
  }

  const done = target.leftKcal === 0;
  const { gym, steps: stepPlan, walk: walkPlan } = target.plan;
  const status = done
    ? isToday
      ? t('move.doneToday')
      : t('move.donePast')
    : isToday
      ? t('move.left', {
          kcal: num(target.leftKcal),
          minutes: num(target.walkMinutesLeft),
          incline: incline(walk.inclinePct),
          speed: speed(walk.speedKmh),
          level: num(target.levelMinutesLeft),
        })
      : t('move.shortPast', { kcal: num(target.leftKcal) });

  const rows: { key: string; icon: SFSymbol; color: string; title: string; detail: string; kcal: number }[] = [];
  if (gym) {
    rows.push({
      key: 'gym',
      icon: 'dumbbell',
      color: colors.data.protein,
      title: t('move.gym', { minutes: num(gym.minutes) }),
      detail: t('move.gymDetail'),
      kcal: gym.kcal,
    });
  }
  rows.push({
    key: 'steps',
    icon: 'figure.arms.open',
    color: colors.data.fiber,
    title: t('move.steps', { steps: num(stepPlan.steps) }),
    detail: steps == null ? t('move.stepsUntracked') : t('move.stepsDone', { steps: num(steps) }),
    kcal: stepPlan.kcal,
  });
  rows.push({
    key: 'walk',
    icon: 'chart.line.uptrend.xyaxis',
    color: colors.data.fat,
    title:
      walkPlan.minutes > 0
        ? t('move.walk', { minutes: num(walkPlan.minutes), incline: incline(walkPlan.inclinePct) })
        : t('move.walkNone'),
    detail:
      walkPlan.minutes > 0
        ? t('move.walkDetail', {
            speed: speed(walkPlan.speedKmh),
            perMin: f.num(walkPlan.kcalPerMin, 1),
            level: num(walkPlan.levelMinutes),
          })
        : t('move.walkNoneDetail'),
    kcal: walkPlan.kcal,
  });

  return (
    <Card style={styles.card}>
      <View style={styles.head}>
        <View style={styles.flex}>
          <Text variant="title" accessibilityRole="header">
            {t('move.title')}
          </Text>
          <Text variant="footnote" color="secondary">
            {trainingDay ? t('move.trainingDay') : t('move.restDay')}
          </Text>
        </View>
        {onLogCardio && isToday ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={t('move.logCardioA11y')}
            onPress={() => {
              haptics.selection();
              onLogCardio();
            }}
            style={({ pressed }) => [styles.toggle, { backgroundColor: colors.surfaceNested, opacity: pressed ? 0.6 : 1 }]}>
            <SymbolIcon name="plus" size={13} color="label" weight="semibold" />
            <Text variant="subheadline" weight="600">
              {t('move.logCardio')}
            </Text>
          </Pressable>
        ) : null}
      </View>

      <View style={styles.numberRow}>
        <Text variant="metric" color={done ? 'tint' : 'label'} style={styles.tabular}>
          {num(target.doneKcal)}
        </Text>
        <Text variant="subheadline" color="secondary">
          {t('move.ofTarget', { target: num(target.targetKcal) })}
        </Text>
      </View>
      <ProgressBar
        progress={target.progress}
        height={8}
        color={done ? colors.tint : colors.data.fat}
        accessibilityLabel={t('move.progressA11y', { done: num(target.doneKcal), target: num(target.targetKcal) })}
      />
      <Text variant="footnote" color={done ? 'tint' : 'secondary'}>
        {status}
      </Text>

      <View style={[styles.plan, { backgroundColor: colors.surfaceNested }]}>
        <Text variant="footnote" weight="600" color="secondary">
          {t('move.planHeading')}
        </Text>
        {rows.map((r) => (
          <View key={r.key} style={styles.row} accessible accessibilityLabel={`${r.title}. ${r.detail}. ${t('move.kcalA11y', { kcal: num(r.kcal) })}`}>
            <LineIcon name={r.icon} size={20} color={r.color} />
            <View style={styles.flex}>
              <Text variant="subheadline" weight="600">
                {r.title}
              </Text>
              <Text variant="caption" color="secondary">
                {r.detail}
              </Text>
            </View>
            <Text variant="subheadline" weight="600" style={styles.tabular}>
              {t('move.kcal', { kcal: num(r.kcal) })}
            </Text>
          </View>
        ))}
      </View>

      {isToday ? (
        <View style={styles.controls}>
          <View style={styles.control}>
            <Text variant="subheadline" style={styles.flex}>
              {t('move.inclineLabel')}
            </Text>
            <Stepper
              value={walk.inclinePct}
              min={WALK_INCLINE.min}
              max={WALK_INCLINE.max}
              step={WALK_INCLINE.step}
              format={incline}
              onChange={(v) => onWalkChange({ ...walk, inclinePct: v })}
              accessibilityLabel={t('move.inclineLabel')}
              decrementLabel={t('move.inclineDown')}
              incrementLabel={t('move.inclineUp')}
            />
          </View>
          <View style={styles.control}>
            <Text variant="subheadline" style={styles.flex}>
              {t('move.speedLabel')}
            </Text>
            <Stepper
              value={walk.speedKmh}
              min={WALK_SPEED.min}
              max={WALK_SPEED.max}
              step={WALK_SPEED.step}
              format={speed}
              onChange={(v) => onWalkChange({ ...walk, speedKmh: v })}
              accessibilityLabel={t('move.speedLabel')}
              decrementLabel={t('move.speedDown')}
              incrementLabel={t('move.speedUp')}
            />
          </View>
        </View>
      ) : null}

      {target.long ? (
        <Text variant="footnote" color="warning">
          {t('move.long', { minutes: num(walkPlan.minutes) })}
        </Text>
      ) : null}
      <Text variant="caption" color="secondary">
        {t('move.footnote')}
      </Text>
    </Card>
  );
}

const styles = StyleSheet.create({
  card: { gap: spacing.md },
  gap: { gap: spacing.md },
  head: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  flex: { flex: 1, minWidth: 0 },
  toggle: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    minHeight: MIN_TOUCH,
    paddingHorizontal: spacing.md,
    borderRadius: 999,
  },
  numberRow: { flexDirection: 'row', alignItems: 'baseline', gap: spacing.sm },
  tabular: { fontVariant: ['tabular-nums'] },
  plan: { borderRadius: 14, padding: spacing.md, gap: spacing.md },
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  controls: { gap: spacing.sm },
  control: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
});
