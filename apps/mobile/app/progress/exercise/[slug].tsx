import { workout } from '@aurafit/core';
import { router, useLocalSearchParams } from 'expo-router';
import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { LineChart } from '@/features/progress/components/LineChart';
import { REPORT_RANGES, RANGE_DAYS, asReportRange, rangeWindow, useMetricFormat, type ReportRange } from '@/features/progress/strength';
import { useSetsCovering, useTimeZone } from '@/features/recovery/useTrainingReport';
import { todayLocal, useCanSync } from '@/features/workout/api';
import { useCatalogNames } from '@/features/workout/catalog';
import { EmptyCard, ErrorCard, LoadingCard, PreviewNote, PushedHeader } from '@/features/workout/components/common';
import { formatShortDate } from '@/features/workout/format';
import { Card, Chip, GroupedList, ListRow, Screen, SegmentedControl, Text, spacing, useTheme } from '@/ui';

type ChartMetric = 'main' | 'load' | 'tonnage';

/** Tiến bộ một bài tập: 1RM ước tính / tạ nặng nhất / khối lượng mỗi buổi theo thời gian. */
export default function ExerciseProgressScreen() {
  const params = useLocalSearchParams<{ slug: string; range?: string }>();
  const slug = typeof params.slug === 'string' ? params.slug : '';
  const { t } = useTranslation('workout');
  const { colors } = useTheme();
  const names = useCatalogNames();
  const mf = useMetricFormat();
  const canSync = useCanSync();
  const tz = useTimeZone();
  const [range, setRange] = useState<ReportRange>(() => asReportRange(params.range));
  const [chartMetric, setChartMetric] = useState<ChartMetric>('main');
  const training = useSetsCovering(RANGE_DAYS[range]);
  const today = todayLocal();
  const known = !!workout.getExercise(slug);

  const { points, summary } = useMemo(() => {
    const win = rangeWindow(range, today);
    const pts = workout
      .exercisePoints(training.sets, slug, tz)
      .filter((p) => p.date >= win.from && p.date <= win.to);
    return { points: pts, summary: workout.summarizeProgress(pts, slug) };
  }, [training.sets, slug, range, today, tz]);

  const metric = summary.metric;
  const loaded = metric === 'one_rm' || metric === 'load';
  const dateLabel = (d: string) => formatShortDate(`${d}T00:00:00`, mf.fmt.language);
  const seriesFor = (m: ChartMetric) => {
    if (m === 'tonnage') return [{ color: colors.data.protein, points: points.map((p) => ({ key: p.date, value: p.tonnageKg || null })) }];
    if (m === 'load') return [{ color: colors.data.carb, points: points.map((p) => ({ key: p.date, value: p.topLoadKg })) }];
    const main = { color: colors.tint, points: points.map((p) => ({ key: p.date, value: workout.metricValue(p, metric) })) };
    return metric === 'one_rm'
      ? [main, { color: colors.data.carb, dashed: true, points: points.map((p) => ({ key: p.date, value: p.topLoadKg })) }]
      : [main];
  };
  const formatY = (v: number) =>
    chartMetric === 'tonnage' ? mf.tonnage(v) : chartMetric === 'load' ? mf.value(v, 'load') : mf.value(v, metric);
  const deltaColor =
    summary.delta === null || summary.delta === 0 ? 'secondary' : summary.delta > 0 ? 'success' : 'destructive';

  return (
    <Screen title={known ? names.exercise(slug) : t('report.title')} eyebrow={t('report.exerciseEyebrow')}>
      <PushedHeader />
      {!canSync ? <PreviewNote /> : null}
      <SegmentedControl
        accessibilityLabel={t('report.rangeLabel')}
        options={REPORT_RANGES.map((r) => ({ value: r, label: t(`report.range.${r}`) }))}
        value={range}
        onChange={setRange}
      />
      {training.isLoading ? <LoadingCard /> : null}
      {training.isError ? <ErrorCard onRetry={training.refetch} /> : null}

      {!training.isLoading && points.length === 0 ? (
        <EmptyCard symbol="chart.line.uptrend.xyaxis" body={t('report.exerciseEmpty')} />
      ) : null}

      {points.length > 0 ? (
        <Card style={{ gap: spacing.md }}>
          <View style={styles.hero}>
            <View style={{ flex: 1, gap: 2 }}>
              <Text variant="footnote" color="secondary">
                {t(`report.metricLong.${metric}`)}
              </Text>
              <Text variant="metricLarge">{summary.last !== null ? mf.value(summary.last, metric) : '–'}</Text>
            </View>
            <View style={{ alignItems: 'flex-end', gap: 2 }}>
              <Text variant="headline" color={deltaColor}>
                {summary.delta === null ? t('report.needTwo') : mf.delta(summary.delta, metric)}
              </Text>
              <Text variant="caption" color="secondary">
                {summary.deltaPct !== null
                  ? t('report.sinceStart', { pct: `${summary.deltaPct > 0 ? '+' : ''}${mf.fmt.num(summary.deltaPct, 1)}` })
                  : t('report.sessions', { count: summary.sessions })}
              </Text>
            </View>
          </View>

          {loaded ? (
            <View style={styles.chips}>
              <Chip label={t(`report.metric.${metric}`)} selected={chartMetric === 'main'} onPress={() => setChartMetric('main')} />
              {metric === 'one_rm' ? (
                <Chip label={t('report.metric.load')} selected={chartMetric === 'load'} onPress={() => setChartMetric('load')} />
              ) : null}
              <Chip label={t('report.metric.tonnage')} selected={chartMetric === 'tonnage'} onPress={() => setChartMetric('tonnage')} />
            </View>
          ) : null}

          <LineChart
            series={seriesFor(chartMetric)}
            formatY={formatY}
            xLabels={[dateLabel(points[0]!.date), dateLabel(points[points.length - 1]!.date)]}
            accessibilityLabel={t('report.chartA11y', {
              name: names.exercise(slug),
              values: points
                .map((p) => {
                  const v = chartMetric === 'tonnage' ? p.tonnageKg : chartMetric === 'load' ? p.topLoadKg : workout.metricValue(p, metric);
                  return v === null ? null : `${dateLabel(p.date)}: ${formatY(v)}`;
                })
                .filter(Boolean)
                .join(', '),
            })}
          />
          {chartMetric === 'main' && metric === 'one_rm' ? (
            <View style={styles.key}>
              <KeySwatch color={colors.tint} label={t('report.metric.one_rm')} />
              <KeySwatch color={colors.data.carb} dashed label={t('report.metric.load')} />
            </View>
          ) : null}

          <View style={styles.stats}>
            <Stat label={t('report.statBest')} value={summary.best !== null ? mf.value(summary.best, metric) : '–'} />
            <Stat label={t('report.statFirst')} value={summary.first !== null ? mf.value(summary.first, metric) : '–'} />
            <Stat label={t('report.tileTonnage')} value={mf.tonnage(summary.tonnageKg)} />
          </View>
        </Card>
      ) : null}

      {points.length > 0 ? (
        <GroupedList header={t('report.sessionsHeader')} footer={metric === 'one_rm' ? t('report.oneRmNote') : undefined}>
          {[...points].reverse().map((p) => (
            <ListRow
              key={p.date}
              title={dateLabel(p.date)}
              subtitle={[
                p.topLoadKg !== null ? t('report.rowTop', { load: mf.value(p.topLoadKg, 'load') }) : null,
                p.oneRmKg !== null ? t('report.rowOneRm', { value: mf.value(p.oneRmKg, 'one_rm') }) : null,
                p.topLoadKg === null && p.bestReps !== null ? t('report.rowReps', { value: mf.value(p.bestReps, 'reps') }) : null,
                t('units.sets', { count: p.sets }),
              ]
                .filter(Boolean)
                .join(' · ')}
              value={p.tonnageKg > 0 ? mf.tonnage(p.tonnageKg) : undefined}
            />
          ))}
        </GroupedList>
      ) : null}

      {known ? (
        <GroupedList>
          <ListRow
            icon="books.vertical.fill"
            iconColor={colors.icon.indigo}
            title={t('report.howTo')}
            chevron
            onPress={() => router.push({ pathname: '/exercises/[slug]', params: { slug } })}
          />
        </GroupedList>
      ) : null}
    </Screen>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <View style={{ flex: 1, gap: 2 }} accessible accessibilityLabel={`${label}: ${value}`}>
      <Text variant="caption" color="secondary" numberOfLines={1}>
        {label}
      </Text>
      <Text variant="headline" numberOfLines={1} adjustsFontSizeToFit>
        {value}
      </Text>
    </View>
  );
}

function KeySwatch({ color, label, dashed }: { color: string; label: string; dashed?: boolean }) {
  return (
    <View style={styles.keyItem}>
      <View style={[styles.keyLine, { borderColor: color, borderStyle: dashed ? 'dashed' : 'solid' }]} />
      <Text variant="caption" color="secondary">
        {label}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  hero: { flexDirection: 'row', alignItems: 'flex-end', gap: spacing.md },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  key: { flexDirection: 'row', gap: spacing.lg },
  keyItem: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  keyLine: { width: 18, borderTopWidth: 2 },
  stats: { flexDirection: 'row', gap: spacing.md },
});
