import { health } from '@aurafit/core';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { View } from 'react-native';

import { useFormat } from '@/features/coach/lib/format';
import { Button, Card, Stepper, Text, haptics, spacing, useTheme } from '@/ui';

import { useLogRestingHr } from '../cardio';
import { TrendSparkline } from './TrendSparkline';

const DEFAULT_RESTING_HR = 60;

/**
 * Resting heart rate: latest value of the period, average and change vs the previous period,
 * a 7-day-mean sparkline (reuses the weight TrendSparkline: line = mean, dots = readings) and
 * a quick manual entry for this morning.
 */
export function RestingHrCard({
  stats,
  trend,
  canLog,
  lastKnownBpm,
}: {
  stats: health.RestingHrStats;
  trend: health.HrTrendPoint[];
  canLog: boolean;
  /** Most recent reading in the viewed period, used as the stepper's start value. */
  lastKnownBpm: number | null;
}) {
  const { t } = useTranslation(['health', 'common']);
  const { colors } = useTheme();
  const f = useFormat();
  const log = useLogRestingHr();
  const [bpm, setBpm] = useState<number | null>(null);
  const value = bpm ?? lastKnownBpm ?? DEFAULT_RESTING_HR;

  const change = stats.change;
  const changeText =
    change == null
      ? stats.avg != null
        ? t('health:cardio.resting.noPrevious')
        : null
      : change < 0
        ? t('health:cardio.resting.changeDown', { value: f.num(Math.abs(change), 1) })
        : change > 0
          ? t('health:cardio.resting.changeUp', { value: f.num(change, 1) })
          : t('health:cardio.resting.changeSame');
  // Lower resting HR = fitter: a drop reads as success, a rise as a neutral note.
  const changeColor = change != null && change < 0 ? colors.success : 'secondary';

  const latestLine = stats.latest
    ? [
        t('health:cardio.resting.latestDate', { date: f.dayMonth(stats.latest.date) }),
        stats.avg != null ? t('health:cardio.resting.avg', { value: f.num(stats.avg, 1) }) : null,
      ]
        .filter(Boolean)
        .join(' · ')
    : null;
  const avgs = trend.map((p) => p.avg);
  const points = trend.map((p) => ({ trendKg: p.avg, weightKg: p.bpm }));

  return (
    <Card style={{ gap: spacing.md }}>
      <Text variant="headline" accessibilityRole="header">
        {t('health:cardio.resting.title')}
      </Text>
      {stats.latest ? (
        <View style={{ gap: spacing.xs }}>
          <Text variant="metricLarge">{t('health:cardio.resting.value', { value: f.num(stats.latest.bpm) })}</Text>
          <Text variant="footnote" color="secondary">
            {latestLine}
          </Text>
          {changeText ? (
            <Text variant="footnote" color={changeColor}>
              {changeText}
            </Text>
          ) : null}
        </View>
      ) : (
        <View style={{ gap: spacing.xs }}>
          <Text variant="subheadline" color="secondary">
            {t('health:cardio.resting.empty')}
          </Text>
          <Text variant="footnote" color="secondary">
            {t('health:cardio.resting.howTo')}
          </Text>
        </View>
      )}
      {points.length > 1 ? (
        <TrendSparkline
          points={points}
          accessibilityLabel={t('health:cardio.resting.chartA11y', {
            from: f.num(avgs[0] ?? null, 0),
            to: f.num(avgs.at(-1) ?? null, 0),
          })}
        />
      ) : null}
      {stats.latest ? (
        <Text variant="caption" color="tertiary">
          {t('health:cardio.resting.hint')}
        </Text>
      ) : null}

      {canLog ? (
        <View style={{ gap: spacing.sm }}>
          <View className="flex-row items-center justify-between" style={{ gap: spacing.sm }}>
            <Text variant="subheadline" style={{ flex: 1 }}>
              {t('health:cardio.resting.logTitle')}
            </Text>
            <Stepper
              value={value}
              onChange={setBpm}
              min={30}
              max={150}
              step={1}
              format={(v) => t('health:cardio.resting.value', { value: v })}
              accessibilityLabel={t('health:cardio.resting.logA11y')}
              decrementLabel={t('common:actions.decrease')}
              incrementLabel={t('common:actions.increase')}
            />
          </View>
          <Button
            title={log.isSuccess && bpm == null ? t('health:cardio.resting.saved') : t('health:cardio.resting.save')}
            variant="tinted"
            size="medium"
            loading={log.isPending}
            onPress={() =>
              log.mutate(value, {
                onSuccess: () => {
                  haptics.success();
                  setBpm(null);
                },
                onError: () => haptics.error(),
              })
            }
          />
          {log.isError ? (
            <Text variant="footnote" color="destructive" accessibilityLiveRegion="polite">
              {t('health:cardio.resting.saveError')}
            </Text>
          ) : null}
        </View>
      ) : null}
    </Card>
  );
}
