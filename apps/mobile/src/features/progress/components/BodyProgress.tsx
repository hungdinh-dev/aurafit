/**
 * "Cơ thể" part of the Tiến độ tab (PRG-11, board TD2): weight trend with its 30-day chart and the
 * weigh-in sheet, sleep bars over a chosen range, and the latest body-composition report.
 */
import { router, type Href } from 'expo-router';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { useBodyScans } from '@/features/body/api';
import { useBodyFormat } from '@/features/body/useBodyFormat';
import { WeightLogSheet } from '@/features/health/components/WeightLogSheet';
import { WeightTrendChart } from '@/features/health/components/WeightTrendChart';
import { useWeightFormat } from '@/features/health/components/weightBits';
import { useWeightTrend } from '@/features/health/useWeightTrend';
import { useCanSync } from '@/features/workout/api';
import { ErrorCard } from '@/features/workout/components/common';
import { Button, FadeIn, GroupedList, ListRow, Skeleton, SkeletonGroup, SkeletonText, Text, spacing, useTheme } from '@/ui';

import type { TabRange } from '../chart';
import { useMetricBars } from '../useMetricBars';
import { BigNumber } from './BigNumber';
import { RangePill } from './RangePill';
import { SectionHead } from './SectionHead';
import { ValueBars } from './ValueBars';

const SLEEP_HEIGHT = 110;

export function BodyProgress() {
  return (
    <View style={styles.wrap}>
      <WeightSection />
      <SleepSection />
      <ScanSection />
    </View>
  );
}

function WeightSection() {
  const { t } = useTranslation(['progress', 'health']);
  const { colors } = useTheme();
  const fmt = useWeightFormat();
  const canSync = useCanSync();
  const data = useWeightTrend();
  const { view } = data;
  const [sheet, setSheet] = useState<{ open: boolean; key: number }>({ open: false, key: 0 });
  const kg = view.hasTrend ? view.trendKg : (view.last?.weightKg ?? null);
  const goal = view.goal;
  const sub = [
    view.hasTrend ? t('tab.weight.trend') : view.last ? t('tab.weight.scale') : t('health:weightTrend.unit'),
    goal ? t('tab.weight.goal', { target: fmt.num(goal.targetKg, 1), left: fmt.one(goal.remainingKg) }) : null,
  ]
    .filter(Boolean)
    .join(' · ');

  return (
    <View style={styles.section}>
      <SectionHead
        title={t('metric.weight')}
        link={{ label: t('tab.details'), a11y: t('health:weightTrend.entry.open'), onPress: () => router.push('/progress/weight' as Href) }}
      />
      {data.isError ? <ErrorCard message={t('health:weightTrend.loadError')} onRetry={data.refetch} /> : null}
      {data.isLoading ? (
        <SkeletonGroup style={styles.section}>
          <SkeletonText variant="largeTitle" width="55%" />
          <Skeleton height={220} radius={14} />
        </SkeletonGroup>
      ) : view.last ? (
        <FadeIn style={styles.section}>
          <BigNumber value={kg === null ? '–' : fmt.one(kg)} unit={sub} />
          <WeightTrendChart view={view} range="30" accent={view.tone === 'warn' ? colors.warning : colors.tint} fmt={fmt} />
        </FadeIn>
      ) : (
        <Text variant="subheadline" color="secondary">
          {t('tab.weight.empty')}
        </Text>
      )}
      <Button
        title={t('health:weightTrend.few.cta')}
        variant="gray"
        size="medium"
        onPress={() => setSheet((s) => ({ open: true, key: s.key + 1 }))}
      />
      <WeightLogSheet
        key={sheet.key}
        visible={sheet.open}
        onClose={() => setSheet((s) => ({ ...s, open: false }))}
        weighIns={data.weighIns}
        today={data.today}
        canSave={canSync}
      />
    </View>
  );
}

function SleepSection() {
  const { t } = useTranslation('progress');
  const { colors } = useTheme();
  const fmt = useWeightFormat();
  const [range, setRange] = useState<TabRange>('thisWeek');
  const bars = useMetricBars(range, 'sleep');
  const duration = (min: number) => {
    const { h, m } = fmt.hm(Math.round(min));
    return t('tab.sleep.value', { h, m: String(m).padStart(2, '0') });
  };
  const { avg } = bars.chart;
  return (
    <View style={styles.section}>
      <SectionHead title={t('metric.sleep')} right={<RangePill value={range} onChange={setRange} />} />
      {bars.isError ? <ErrorCard message={t('error')} onRetry={bars.refetch} /> : null}
      {bars.isLoading ? (
        <SkeletonText variant="subheadline" width="70%" />
      ) : avg === null ? (
        <Text variant="subheadline" color="secondary">
          {t('tab.sleep.empty')}
        </Text>
      ) : (
        <Text variant="subheadline" color="secondary">
          <Text variant="headline">{duration(avg)}</Text> {t('avgLabel.sleepNight')}
        </Text>
      )}
      {bars.isLoading || avg !== null ? (
        <ValueBars
          chart={bars.chart}
          height={SLEEP_HEIGHT}
          color={colors.data.sleep}
          format={(v) => {
            const { h, m } = fmt.hm(Math.round(v));
            return `${h}:${String(m).padStart(2, '0')}`;
          }}
          loading={bars.isLoading}
          accessibilityLabel={t('chartA11y', {
            metric: t('metric.sleep'),
            range: t(`tab.range.${range}`),
            avg: avg === null ? '–' : duration(avg),
          })}
        />
      ) : null}
    </View>
  );
}

function ScanSection() {
  const { t } = useTranslation(['progress', 'body']);
  const fmt = useBodyFormat();
  const scans = useBodyScans();
  const last = scans.data?.at(-1) ?? null;
  const facts = last
    ? [
        last.main.fatPct == null ? null : t('tab.scan.fat', { value: fmt.one(last.main.fatPct) }),
        last.main.muscleKg == null ? null : t('tab.scan.muscle', { value: fmt.one(last.main.muscleKg) }),
      ].filter(Boolean)
    : [];
  return (
    <View style={styles.section}>
      <SectionHead title={t('tab.scan.title')} />
      {scans.isError ? <ErrorCard message={t('body:loadError')} onRetry={() => void scans.refetch()} /> : null}
      {scans.isLoading ? <SkeletonText variant="subheadline" lines={2} /> : null}
      {!scans.isLoading && !scans.isError && !last ? (
        <Text variant="subheadline" color="secondary">
          {t('tab.scan.empty')}
        </Text>
      ) : null}
      <GroupedList plain>
        {last ? (
          <ListRow
            title={t('tab.scan.last', { date: fmt.date(last.date) })}
            subtitle={facts.length ? facts.join(' · ') : t('body:entry.hint')}
            onPress={() => router.push('/progress/body' as Href)}
          />
        ) : null}
        <ListRow title={t('tab.scan.add')} onPress={() => router.push('/progress/body/scan' as Href)} />
      </GroupedList>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: spacing.section },
  section: { gap: spacing.md },
});
