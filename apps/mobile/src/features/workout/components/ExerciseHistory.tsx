/**
 * "Lịch sử của bạn" of an exercise (WRK-43): progress chart by day / week / month, records, and every
 * workout with this exercise in the time shown. Replaces the separate strength page per exercise.
 */
import { time, workout } from '@aurafit/core';
import { router } from 'expo-router';
import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { TrendChart } from '@/features/progress/components/TrendChart';
import { useMetricFormat } from '@/features/progress/strength';
import { usePeriodLabel, useTimeZone } from '@/features/recovery/useTrainingReport';
import { Card, Chip, FadeIn, GroupedList, ListRow, PressScale, SegmentedControl, SkeletonCard, SkeletonText, SymbolIcon, Text, haptics, spacing, useTheme } from '@/ui';

import { todayLocal, useCanSync, usePersonalBests } from '../api';
import { exerciseSessions, type ExerciseSession } from '../exerciseSessions';
import { formatShortDate, localeOf } from '../format';
import { EmptyCard, ErrorCard, PreviewNote } from './common';
import { SimilarExercises } from './SimilarExercises';

export const TREND_KINDS: readonly workout.PeriodKind[] = ['day', 'week', 'month'];
export const asTrendKind = (v: unknown): workout.PeriodKind => TREND_KINDS.find((k) => k === v) ?? 'day';

export function ExerciseHistory({
  slug,
  name,
  logs,
  isLoading,
  isError,
  onRetry,
  initialKind,
}: {
  slug: string;
  name: string;
  logs: readonly workout.SetLog[];
  isLoading: boolean;
  isError: boolean;
  onRetry: () => void;
  initialKind: workout.PeriodKind;
}) {
  const { t } = useTranslation('workout');
  const { colors } = useTheme();
  const mf = useMetricFormat();
  const lang = mf.fmt.language;
  const periods = usePeriodLabel();
  const tz = useTimeZone();
  const today = todayLocal();
  const canSync = useCanSync();
  const bests = usePersonalBests(slug);
  const [kind, setKind] = useState(initialKind);
  const [picked, setPicked] = useState<workout.TrendMetric | null>(null);
  const [day, setDay] = useState<string | null>(null);

  const { points, sessions, metrics } = useMemo(() => {
    const all = workout.exercisePoints(logs, slug, tz);
    return { points: all, sessions: exerciseSessions(logs, slug, tz), metrics: workout.trendMetrics(all, slug) };
  }, [logs, slug, tz]);
  const metric = picked && metrics.includes(picked) ? picked : metrics[0]!;
  const window = workout.trendWindow(kind, today);
  const trend = workout.exerciseTrend(points, kind, metric, window);
  const shown = sessions.filter((s) => s.date >= window.from && s.date <= window.to);

  const tonnage = shown.reduce((sum, s) => sum + s.tonnageKg, 0);

  const format = (v: number) => (metric === 'tonnage' ? mf.tonnage(v) : mf.value(v, metric));
  const setText = (s: workout.SetLog) => {
    const load = workout.setLoadKg(s);
    const count = s.reps ?? (s.durationSec != null ? t('report.seconds', { value: s.durationSec }) : 0);
    if (load !== null) return `${mf.fmt.num(load)} × ${count}`;
    return typeof count === 'number' ? t('units.reps', { value: count }) : count;
  };
  const setsText = (s: ExerciseSession) => s.sets.map(setText).join(' · ');
  const open = (s: ExerciseSession) =>
    s.sessionId ? router.push({ pathname: '/workout/summary/[sessionId]', params: { sessionId: s.sessionId } }) : undefined;

  if (isLoading) return <SkeletonCard lines={6} />;
  if (isError) return <ErrorCard onRetry={onRetry} />;
  if (points.length === 0) {
    return (
      <>
        {!canSync ? <PreviewNote /> : null}
        <EmptyCard symbol="chart.line.uptrend.xyaxis" body={t('exercise.noHistory')} />
        <SimilarExercises slug={slug} />
      </>
    );
  }

  const found = trend.findIndex((p) => p.date === day);
  const index = found >= 0 ? found : trend.length - 1;
  const point = trend[index];
  const first = trend[0];
  const delta = point && first && point !== first ? Math.round((point.value - first.value) * 10) / 10 : null;
  const pct = delta !== null && first!.value > 0 ? Math.round((delta / first!.value) * 1000) / 10 : null;
  const sign = (v: number) => (v > 0 ? '+' : v < 0 ? '−' : '±');
  const axisLabel = (d: string) =>
    new Intl.DateTimeFormat(localeOf(lang), kind === 'month' ? { month: 'short' } : { day: 'numeric', month: 'numeric' }).format(
      new Date(`${d}T00:00:00`)
    );
  // The workout behind the point: the day itself, or the day the best of the week / month was reached.
  const sourceDay = point?.bestOn ?? (kind === 'day' ? point?.date : undefined);
  const source = sourceDay ? sessions.find((s) => s.sets.some((x) => time.localDate(x.completedAt, tz) === sourceDay)) : undefined;
  const count = point ? `${t('exercise.trend.days', { count: point.days })} · ${t('units.sets', { count: point.sets })}` : '';

  const best = workout.bestEstimatedOneRm(logs);
  const maxLoad = bests.data?.max_load;

  return (
    <FadeIn style={styles.page}>
      {!canSync ? <PreviewNote /> : null}
      <SegmentedControl
        accessibilityLabel={t('exercise.trend.kindLabel')}
        options={TREND_KINDS.map((k) => ({ value: k, label: t(`period.kind.${k}`) }))}
        value={kind}
        onChange={(k) => {
          setKind(k);
          setDay(null);
        }}
      />
      <Card style={styles.card}>
        <View style={styles.hero}>
          <View style={styles.flex}>
            <Text variant="footnote" color="secondary">
              {t(`exercise.trend.metric.${metric}`)} · {t(`exercise.trend.window.${kind}`)}
            </Text>
            {point ? (
              <View style={styles.value}>
                <Text variant="metricLarge" numberOfLines={1} style={styles.number}>
                  {format(point.value)}
                </Text>
                <Text variant="subheadline" color="tint" weight="600" style={styles.date}>
                  {periods.title(point.period)}
                </Text>
              </View>
            ) : null}
          </View>
          {delta !== null ? (
            <View style={styles.delta}>
              <Text variant="headline" color={delta === 0 ? 'secondary' : delta > 0 ? 'success' : 'destructive'}>
                {sign(delta)}
                {format(Math.abs(delta))}
              </Text>
              <Text variant="caption" color="secondary">
                {pct !== null ? t('report.sinceStart', { pct: `${sign(pct)}${mf.fmt.num(Math.abs(pct), 1)}` }) : ''}
              </Text>
            </View>
          ) : null}
        </View>

        {point ? (
          <TrendChart
            key={`${kind}-${metric}`}
            points={trend}
            selected={index}
            onSelect={(i) => setDay(trend[i]!.date)}
            formatY={format}
            formatX={axisLabel}
            minStep={metric === 'tonnage' ? 100 : 1}
            accessibilityLabel={t('report.chartA11y', {
              name,
              values: trend.map((p) => `${periods.title(p.period)}: ${format(p.value)}`).join(', '),
            })}
            valueText={`${periods.title(point.period)}, ${format(point.value)}`}
          />
        ) : (
          <Text variant="subheadline" color="secondary" align="center" style={styles.empty}>
            {t(shown.length > 0 && metric === 'one_rm' ? 'exercise.trend.noOneRm' : 'exercise.trend.emptyWindow')}
          </Text>
        )}
        {trend.length === 1 ? (
          <Text variant="footnote" color="secondary" align="center">
            {t(`exercise.trend.needOne.${kind}`)}
          </Text>
        ) : null}

        {point ? (
          <PressScale
            accessibilityRole="button"
            accessibilityLabel={source ? `${t('exercise.trend.open')}: ${setsText(source)}` : count}
            disabled={!source?.sessionId}
            onPress={() => {
              if (!source) return;
              haptics.selection();
              open(source);
            }}
            style={[styles.source, { backgroundColor: colors.fill }]}>
            <View style={styles.flex}>
              <Text variant="subheadline" weight="600">
                {source ? setsText(source) : count}
              </Text>
              {source ? (
                <Text variant="caption" color="secondary">
                  {kind === 'day' ? t('exercise.trend.open') : `${t('exercise.trend.bestOn', { date: formatShortDate(`${sourceDay}T00:00:00`, lang) })} · ${count}`}
                </Text>
              ) : null}
            </View>
            {source?.sessionId ? <SymbolIcon name="chevron.right" size={14} color="secondary" /> : null}
          </PressScale>
        ) : null}

        {metrics.length > 1 ? (
          <View style={styles.chips}>
            {metrics.map((m) => (
              <Chip key={m} label={t(`exercise.trend.chip.${m}`)} selected={m === metric} onPress={() => setPicked(m)} />
            ))}
          </View>
        ) : null}
        {metric === 'one_rm' ? (
          <Text variant="caption" color="secondary">
            {t('report.oneRmNote')}
          </Text>
        ) : null}

        {trend.length > 1 ? (
          <View style={styles.stats}>
            <Stat label={t('report.statBest')} value={format(Math.max(...trend.map((p) => p.value)))} />
            <Stat label={t('report.statFirst')} value={format(first!.value)} />
            {tonnage > 0 ? (
              <Stat label={t('report.tileTonnage')} value={mf.tonnage(tonnage)} />
            ) : (
              <Stat label={t('report.tileSessions')} value={String(shown.length)} />
            )}
          </View>
        ) : null}
      </Card>

      <GroupedList>
        <ListRow
          icon="trophy.fill"
          iconColor={colors.icon.orange}
          title={t('exercise.pr')}
          value={
            bests.isLoading
              ? undefined
              : maxLoad != null
                ? mf.fmt.kg(maxLoad)
                : best
                  ? `${mf.fmt.kg(best.set.loadKg)} × ${best.set.reps ?? 0}`
                  : '—'
          }
          trailing={bests.isLoading ? <SkeletonText variant="subheadline" width={56} /> : undefined}
        />
        <ListRow
          icon="chart.line.uptrend.xyaxis"
          iconColor={colors.icon.green}
          title={t('exercise.oneRm')}
          value={bests.isLoading ? undefined : bests.data?.est_1rm != null ? mf.fmt.kg(bests.data.est_1rm) : best ? mf.fmt.kg(best.oneRmKg) : '—'}
          trailing={bests.isLoading ? <SkeletonText variant="subheadline" width={56} /> : undefined}
        />
      </GroupedList>

      <SimilarExercises slug={slug} />

      {shown.length > 0 ? (
        <GroupedList header={`${t('report.sessionsHeader')} · ${t(`exercise.trend.window.${kind}`)}`}>
          {shown.map((s) => (
            <ListRow
              key={s.sessionId ?? s.date}
              title={formatShortDate(`${s.date}T00:00:00`, lang)}
              subtitle={setsText(s)}
              value={s.tonnageKg > 0 ? mf.tonnage(s.tonnageKg) : undefined}
              onPress={s.sessionId ? () => open(s) : undefined}
            />
          ))}
        </GroupedList>
      ) : null}
    </FadeIn>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <View style={styles.stat} accessible accessibilityLabel={`${label}: ${value}`}>
      <Text variant="caption" color="secondary" numberOfLines={1}>
        {label}
      </Text>
      <Text variant="headline" numberOfLines={1} adjustsFontSizeToFit>
        {value}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  page: { gap: spacing.lg },
  card: { gap: spacing.md },
  hero: { flexDirection: 'row', alignItems: 'flex-end', gap: spacing.md },
  flex: { flex: 1, minWidth: 0, gap: 2 },
  value: { flexDirection: 'row', alignItems: 'baseline', flexWrap: 'wrap', columnGap: spacing.sm },
  // Fits "102,5 kg" on one line beside the change, on a 360-pt screen too.
  number: { fontSize: 34, lineHeight: 42 },
  date: { flexShrink: 1 },
  delta: { alignItems: 'flex-end', gap: 2 },
  empty: { paddingVertical: spacing.xl },
  source: { minHeight: 44, borderRadius: 14, paddingHorizontal: spacing.md, paddingVertical: 10, flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  stats: { flexDirection: 'row', gap: spacing.md },
  stat: { flex: 1, gap: 2 },
});
