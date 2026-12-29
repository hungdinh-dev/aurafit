/**
 * "Ăn uống" part of the Tiến độ tab (PRG-11, board TD3): calories, protein or water over a range
 * against the plan's target, then the calorie statistics (PRG-06) and the plan (NUT-17).
 */
import { health } from '@aurafit/core';
import { router, type Href } from 'expo-router';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { useFormat } from '@/features/coach/lib/format';
import { useLatestWeightKg } from '@/features/health/cardio';
import { useCurrentTargets } from '@/features/nutrition/api';
import { ErrorCard } from '@/features/workout/components/common';
import { Chip, GroupedList, ListRow, SkeletonText, Text, spacing, useTheme } from '@/ui';

import type { TabRange } from '../chart';
import { useMetricBars } from '../useMetricBars';
import { BigNumber } from './BigNumber';
import { RangePill } from './RangePill';
import { ValueBars } from './ValueBars';

const METRICS = ['kcal', 'protein', 'water'] as const;
type FoodMetric = (typeof METRICS)[number];
const HEIGHT = 160;

export function FoodProgress() {
  const { t } = useTranslation('progress');
  const { colors } = useTheme();
  const f = useFormat();
  const [metric, setMetric] = useState<FoodMetric>('kcal');
  const [range, setRange] = useState<TabRange>('thisWeek');
  const targets = useCurrentTargets().data?.current ?? null;
  const weightKg = useLatestWeightKg().data ?? null;
  const target =
    metric === 'kcal'
      ? (targets?.kcal ?? null)
      : metric === 'protein'
        ? (targets?.protein_g ?? null)
        : weightKg && weightKg > 0
          ? health.waterTargetMl({ weightKg })
          : null;
  const bars = useMetricBars(range, metric, target === null ? null : Number(target));
  const { avg } = bars.chart;

  const num = (v: number) => (metric === 'water' ? f.liters(v) : f.num(v));
  const color = metric === 'kcal' ? colors.tint : colors.data[metric];
  const daily = range === 'thisWeek' || range === 'day';
  const note = [
    // Water: the target of a rest day; what a training day adds is said next to it.
    bars.target === null ? null : t(`tab.food.target.${metric}`, { value: num(bars.target), extra: num(health.TRAINING_DAY_EXTRA_ML) }),
    daily ? t('tab.food.logged', { count: bars.logged, total: bars.total }) : null,
  ]
    .filter(Boolean)
    .join(' · ');
  const plan = targets ? t('tab.food.planSub', { kcal: f.num(targets.kcal), protein: f.num(Number(targets.protein_g)) }) : undefined;

  return (
    <View style={styles.wrap}>
      <View style={styles.controls}>
        <View style={styles.chips} accessibilityLabel={t('metricA11y')}>
          {METRICS.map((m) => (
            <Chip key={m} label={t(`metric.${m}`)} selected={metric === m} onPress={() => setMetric(m)} />
          ))}
        </View>
        <RangePill value={range} onChange={setRange} />
      </View>

      {bars.isError ? <ErrorCard message={t('error')} onRetry={bars.refetch} /> : null}

      <View style={styles.numbers}>
        {bars.isLoading ? (
          <>
            <SkeletonText variant="largeTitle" width="60%" />
            <SkeletonText variant="subheadline" width="75%" />
          </>
        ) : (
          <>
            <BigNumber
              value={avg === null ? '–' : num(avg)}
              unit={avg !== null ? t(`tab.food.unit.${metric}`) : bars.logged > 0 ? t('tab.food.onlyToday') : t('empty')}
            />
            {note ? (
              <Text variant="subheadline" color="secondary">
                {note}
              </Text>
            ) : null}
          </>
        )}
      </View>

      {bars.isLoading || bars.logged > 0 ? (
        <ValueBars
          chart={bars.chart}
          height={HEIGHT}
          color={color}
          format={num}
          targetLabel={t('tab.food.targetLine')}
          loading={bars.isLoading}
          accessibilityLabel={t('chartA11y', {
            metric: t(`metric.${metric}`),
            range: t(`tab.range.${range}`),
            avg: avg === null ? '–' : num(avg),
          })}
        />
      ) : null}
      {daily ? (
        <Text variant="footnote" color="secondary">
          {t(metric === 'water' ? 'tab.closedNote' : 'tab.food.todayNote')}
        </Text>
      ) : null}

      <GroupedList plain>
        <ListRow title={t('stats.open')} subtitle={t('stats.openHint')} onPress={() => router.push('/progress/stats' as Href)} />
        <ListRow title={t('tab.food.plan')} subtitle={plan} onPress={() => router.navigate('/plan' as Href)} />
      </GroupedList>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: spacing.lg },
  controls: { flexDirection: 'row', alignItems: 'flex-start', gap: spacing.sm },
  chips: { flex: 1, flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  numbers: { gap: 2 },
});
