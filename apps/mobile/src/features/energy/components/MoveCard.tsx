import type { nutrition } from '@aurafit/core';
import { useTranslation } from 'react-i18next';
import { Pressable, StyleSheet, View } from 'react-native';

import { useFormat } from '@/features/coach/lib/format';
import {
  Card,
  LineIcon,
  MIN_TOUCH,
  ProgressBar,
  RollingNumber,
  Skeleton,
  SkeletonGroup,
  SkeletonText,
  SymbolIcon,
  Text,
  haptics,
  spacing,
  useTheme,
  type SFSymbol,
} from '@/ui';

import { walkMinutesFor, type WalkSetting } from '../move';
import { FlameRing } from './FlameRing';

const FLAME_SIZE = 148;

/**
 * Today "Vận động" card (canvas H1b; HLT-08, PRG-05), under the meals card. Same shape as the
 * "Calo & dinh dưỡng" card: a flame outline that fills bottom → top with the activity kcal done
 * against the movement target, three facts (target, steps, left), then two bars – weights and
 * cardio against their share of the plan. The full plan and the walk steppers stay on the Train
 * tab (`MoveTargetCard`), which "Chi tiết" opens.
 */
export function MoveCard({
  target,
  trainingDay,
  steps,
  gymKcal,
  cardioKcal,
  walk,
  isToday,
  dateLabel,
  loading,
  expanded = false,
  onDetails,
  onLogCardio,
}: {
  target: nutrition.MoveTarget | null;
  trainingDay: boolean;
  /** Steps counted that day, `null` when not tracked. */
  steps: number | null;
  gymKcal: number;
  cardioKcal: number;
  walk: WalkSetting;
  isToday: boolean;
  /** Train tab, another day picked in the week strip: "Thứ 3, 15/12" in the subtitle. */
  dateLabel?: string | null;
  loading: boolean;
  /** Train tab: the plan is open under the card and the link closes it. */
  expanded?: boolean;
  onDetails: () => void;
  /** "+" on the cardio bar (hidden when absent, e.g. signed-out preview or a past day). */
  onLogCardio?: () => void;
}) {
  const { t } = useTranslation('today');
  const { colors } = useTheme();
  const f = useFormat();
  const num = (v: number) => f.num(v);

  const header = (
    <View style={styles.head}>
      <View style={styles.flex}>
        <Text variant="title" accessibilityRole="header">
          {t('moveCard.title')}
        </Text>
        {!loading && target ? (
          <Text variant="footnote" color="secondary">
            {t(trainingDay ? 'moveCard.trainingDay' : 'moveCard.restDay')} ·{' '}
            {t(isToday ? 'moveCard.soFar' : 'moveCard.wholeDay')}
            {dateLabel ? ` · ${dateLabel}` : ''}
          </Text>
        ) : null}
      </View>
      <Pressable
        accessibilityRole={expanded ? 'button' : 'link'}
        accessibilityLabel={t(expanded ? 'moveBar.closeA11y' : 'moveCard.detailsA11y')}
        hitSlop={6}
        onPress={() => {
          haptics.selection();
          onDetails();
        }}
        style={({ pressed }) => [styles.link, { opacity: pressed ? 0.5 : 1 }]}>
        <Text variant="subheadline" color="tint" weight="600">
          {t(expanded ? 'moveBar.close' : 'moveCard.details')}
        </Text>
        <SymbolIcon name={expanded ? 'chevron.up' : 'chevron.right'} size={13} color="tint" weight="semibold" />
      </Pressable>
    </View>
  );

  if (loading) {
    return (
      <Card style={styles.card}>
        {header}
        <SkeletonGroup style={styles.row}>
          <Skeleton width={FLAME_SIZE} height={FLAME_SIZE} radius={FLAME_SIZE / 2} />
          <View style={styles.facts}>
            <SkeletonText variant="headline" width={90} />
            <SkeletonText variant="headline" width={90} />
            <SkeletonText variant="headline" width={90} />
          </View>
        </SkeletonGroup>
      </Card>
    );
  }

  if (!target) {
    return (
      <Card style={styles.card}>
        {header}
        <Text variant="footnote" color="secondary">
          {t('move.noBody')}
        </Text>
      </Card>
    );
  }

  const reached = target.leftKcal === 0;
  const ringColor = reached ? colors.tint : colors.data.fat;
  const { gym, walk: walkPlan } = target.plan;
  const gymPlan = gym?.kcal ?? 0;
  const cardioPlan = walkPlan.kcal;
  const cardioLeft = Math.max(0, cardioPlan - cardioKcal);

  const stepsSub =
    steps == null
      ? t('moveCard.stepsNone')
      : target.stepsDoneKcal > 0
        ? t('moveCard.stepsKcal', { kcal: num(target.stepsDoneKcal) })
        : t('moveCard.stepsInDevice');

  const gymNote =
    gymKcal > 0
      ? t('moveCard.burned')
      : trainingDay
        ? isToday
          ? t('moveCard.gymHint', { minutes: num(gym?.minutes ?? 60) })
          : t('moveCard.gymMissed')
        : t(isToday ? 'moveCard.gymRestToday' : 'moveCard.gymRestPast');
  const cardioNote =
    cardioKcal > 0 && cardioLeft === 0
      ? t('moveCard.burned')
      : isToday && cardioLeft > 0
        ? t('moveCard.cardioHint', {
            incline: num(walk.inclinePct),
            speed: f.num(walk.speedKmh, 1),
            minutes: num(walkMinutesFor(cardioLeft, walkPlan.kcalPerMin)),
          })
        : cardioPlan === 0
          ? t('moveCard.cardioNone')
          : cardioKcal > 0
            ? t('moveCard.burned')
            : t('moveCard.cardioMissed');

  const bars: {
    key: string;
    icon: SFSymbol;
    color: string;
    name: string;
    value: string;
    of: string | null;
    progress: number;
    note: string;
    onAdd?: () => void;
  }[] = [
    {
      key: 'gym',
      icon: 'dumbbell',
      color: colors.data.protein,
      name: t('moveCard.gym'),
      value: !trainingDay && gymKcal === 0 ? t('moveCard.rest') : num(gymKcal),
      of: gymPlan > 0 ? t('moveCard.of', { kcal: num(gymPlan) }) : null,
      progress: gymPlan > 0 ? gymKcal / gymPlan : gymKcal > 0 ? 1 : 0,
      note: gymNote,
    },
    {
      key: 'cardio',
      icon: 'bolt.heart.fill',
      color: colors.data.sugar,
      name: t('moveCard.cardio'),
      value: num(cardioKcal),
      of: cardioPlan > 0 ? t('moveCard.of', { kcal: num(cardioPlan) }) : null,
      progress: cardioPlan > 0 ? cardioKcal / cardioPlan : cardioKcal > 0 ? 1 : 0,
      note: cardioNote,
      onAdd: onLogCardio && isToday ? onLogCardio : undefined,
    },
  ];

  return (
    <Card style={styles.card}>
      {header}
      <View style={styles.row}>
        <FlameRing
          size={FLAME_SIZE}
          progress={target.progress}
          color={ringColor}
          accessibilityLabel={t('moveCard.ringA11y', { done: num(target.doneKcal), target: num(target.targetKcal) })}>
          <Text variant="caption" color="secondary">
            {t('moveCard.burnedLabel')}
          </Text>
          <RollingNumber value={num(target.doneKcal)} variant="metric" />
          <Text variant="caption" color="secondary">
            {t('moveCard.ofTarget', { kcal: num(target.targetKcal) })}
          </Text>
        </FlameRing>
        <View style={styles.facts}>
          <Fact icon="target" color={colors.data.fat} label={t('moveCard.target')} value={t('moveCard.kcal', { kcal: num(target.targetKcal) })} />
          <Fact
            icon="figure.arms.open"
            color={colors.data.water}
            label={t('moveCard.steps')}
            value={steps == null ? '–' : num(steps)}
            sub={stepsSub}
          />
          <Fact
            icon={reached ? 'checkmark.circle.fill' : 'flame.fill'}
            color={reached ? colors.tint : colors.streak}
            label={reached ? t('moveCard.reached') : t(isToday ? 'moveCard.left' : 'moveCard.short')}
            value={
              reached
                ? t('moveCard.over', { kcal: num(Math.max(0, target.doneKcal - target.targetKcal)) })
                : t('moveCard.kcal', { kcal: num(target.leftKcal) })
            }
            valueColor={reached ? 'tint' : 'label'}
          />
        </View>
      </View>

      <View style={[styles.bars, { borderTopColor: colors.separator }]}>
        {bars.map((b) => (
          <View key={b.key} style={styles.bar}>
            <View style={[styles.badge, { backgroundColor: colors.surfaceNested }]}>
              <LineIcon name={b.icon} size={18} color={b.color} />
            </View>
            <View style={styles.barBody}>
              <View style={styles.barHead}>
                <Text variant="subheadline" weight="600" style={styles.flex} numberOfLines={1}>
                  {b.name}
                </Text>
                <Text variant="subheadline" weight="700" style={styles.tabular}>
                  {b.value}
                </Text>
                {b.of ? (
                  <Text variant="subheadline" color="secondary" style={styles.tabular}>
                    {b.of}
                  </Text>
                ) : null}
              </View>
              <ProgressBar
                progress={Math.min(1, Math.max(0, b.progress))}
                height={6}
                color={b.color}
                accessibilityLabel={`${b.name}: ${b.value}${b.of ? ' ' + b.of : ''}`}
              />
              <Text variant="caption" color="secondary">
                {b.note}
              </Text>
            </View>
            {b.onAdd ? (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={t('move.logCardioA11y')}
                onPress={() => {
                  haptics.selection();
                  b.onAdd?.();
                }}
                style={({ pressed }) => [styles.add, { opacity: pressed ? 0.5 : 1 }]}>
                <SymbolIcon name="plus" size={18} color="tint" weight="semibold" />
              </Pressable>
            ) : null}
          </View>
        ))}
      </View>
    </Card>
  );
}

function Fact({
  icon,
  color,
  label,
  value,
  sub,
  valueColor = 'label',
}: {
  icon: SFSymbol;
  color: string;
  label: string;
  value: string;
  sub?: string;
  valueColor?: 'label' | 'tint';
}) {
  return (
    <View style={styles.fact}>
      <LineIcon name={icon} size={22} color={color} />
      <View style={styles.flex}>
        <Text variant="footnote" color="secondary">
          {label}
        </Text>
        <RollingNumber value={value} variant="headline" weight="700" color={valueColor} />
        {sub ? (
          <Text variant="caption" color="tertiary">
            {sub}
          </Text>
        ) : null}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  card: { gap: spacing.lg },
  head: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  flex: { flex: 1, minWidth: 0 },
  link: { flexDirection: 'row', alignItems: 'center', gap: 2, minHeight: MIN_TOUCH, paddingLeft: spacing.sm },
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.lg },
  facts: { flex: 1, gap: 14 },
  fact: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  bars: { gap: 14, paddingTop: 14, borderTopWidth: StyleSheet.hairlineWidth },
  bar: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  badge: { width: 32, height: 32, borderRadius: 16, alignItems: 'center', justifyContent: 'center' },
  barBody: { flex: 1, minWidth: 0, gap: 6 },
  barHead: { flexDirection: 'row', alignItems: 'baseline', gap: 4 },
  tabular: { fontVariant: ['tabular-nums'] },
  add: { width: MIN_TOUCH, height: MIN_TOUCH, alignItems: 'center', justifyContent: 'center' },
});
