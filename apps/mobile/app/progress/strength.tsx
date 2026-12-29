import { workout } from '@aurafit/core';
import { router } from 'expo-router';
import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, StyleSheet, View } from 'react-native';

import { RecordList } from '@/features/progress/components/RecordList';
import { Sparkline } from '@/features/progress/components/Sparkline';
import { signedPct } from '@/features/progress/reportFormat';
import { REPORT_RANGES, RANGE_DAYS, rangeWindow, useMetricFormat, type ReportRange } from '@/features/progress/strength';
import { useCompletedSets } from '@/features/progress/useWeekReport';
import { BODY_ORDER } from '@/features/recovery/useRecovery';
import { useTimeZone } from '@/features/recovery/useTrainingReport';
import { todayLocal, useCanSync } from '@/features/workout/api';
import { useCatalogNames } from '@/features/workout/catalog';
import { EmptyCard, ErrorCard, LoadingCard, PreviewNote, PushedHeader } from '@/features/workout/components/common';
import { formatShortDate } from '@/features/workout/format';
import { Card, GroupedList, ListRow, MIN_TOUCH, Screen, SegmentedControl, Text, haptics, radii, spacing, useTheme } from '@/ui';

type Tab = 'exercises' | 'muscles' | 'records';

/**
 * Báo cáo sức mạnh – how much each exercise and each muscle went up over 4 weeks … 1 year:
 * estimated 1RM / top load per exercise, and the strength of each muscle (WRK-45, board BT3), which
 * opens its own page. Only completed workouts count. "Kỷ lục" lists the records (WRK-07).
 */
export default function StrengthReportScreen() {
  const { t } = useTranslation('workout');
  const { colors } = useTheme();
  const names = useCatalogNames();
  const mf = useMetricFormat();
  const canSync = useCanSync();
  const tz = useTimeZone();
  const [range, setRange] = useState<ReportRange>('3m');
  const [tab, setTab] = useState<Tab>('exercises');
  const training = useCompletedSets(RANGE_DAYS[range] + 7);
  const today = todayLocal();

  const report = useMemo(() => {
    const win = rangeWindow(range, today);
    const exercises = workout.exerciseProgressList(training.sets, win, tz);
    const trained = BODY_ORDER.map((m) => workout.muscleStrength(training.sets, m, null, win, tz)).filter((m) => m.exercises.length > 0);
    const muscles = trained.filter((m) => m.deltaPct !== null).sort((a, b) => b.deltaPct! - a.deltaPct!);
    const waiting = trained.filter((m) => m.deltaPct === null);
    const inRange = training.sets.filter((s) => {
      const d = todayLocal(new Date(s.completedAt));
      return d >= win.from && d <= win.to && workout.isWorkingSet(s);
    });
    const sessions = new Set(inRange.map((s) => s.sessionId ?? s.completedAt.slice(0, 10))).size;
    const tonnage = inRange.reduce((sum, s) => sum + workout.setTonnageKg(s), 0);
    const comparable = exercises.filter((e) => e.summary.delta !== null);
    const improved = comparable.filter((e) => (e.summary.delta ?? 0) > 0);
    const top = [...improved].sort((a, b) => (b.summary.deltaPct ?? 0) - (a.summary.deltaPct ?? 0)).slice(0, 3);
    return { win, exercises, muscles, waiting, sessions, sets: inRange.length, tonnage, comparable, improved, top };
  }, [training.sets, range, today, tz]);

  const deltaColor = (v: number | null) => (v === null || v === 0 ? colors.secondaryLabel : v > 0 ? colors.success : colors.destructive);
  const openMuscle = (m: workout.MuscleCode) => router.push({ pathname: '/progress/muscle', params: { m, range } });
  const openExercise = (slug: string) =>
    router.push({
      pathname: '/exercises/[slug]',
      params: { slug, tab: 'history', by: range === '1y' ? 'month' : range === '6m' ? 'week' : 'day' },
    });

  return (
    <Screen title={t('report.title')} eyebrow={t('report.eyebrow')}>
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

      <Card style={{ gap: spacing.md }}>
        <Text variant="footnote" color="secondary">
          {t('report.window', {
            from: formatShortDate(`${report.win.from}T00:00:00`, mf.fmt.language),
            to: formatShortDate(`${report.win.to}T00:00:00`, mf.fmt.language),
          })}
        </Text>
        <View style={styles.tiles}>
          <Tile label={t('report.tileSessions')} value={mf.fmt.num(report.sessions, 0)} />
          <Tile label={t('report.tileSets')} value={mf.fmt.num(report.sets, 0)} />
          <Tile label={t('report.tileTonnage')} value={mf.tonnage(report.tonnage)} />
          <Tile
            label={t('report.tileImproved')}
            value={`${mf.fmt.num(report.improved.length, 0)}/${mf.fmt.num(report.comparable.length, 0)}`}
          />
        </View>
      </Card>

      {report.top.length > 0 ? (
        <GroupedList header={t('report.topHeader')}>
          {report.top.map((e) => (
            <ProgressRow
              key={e.slug}
              title={names.exerciseEn(e.slug)}
              subtitle={names.exerciseSub(
                e.slug,
                t('report.topSub', {
                  from: mf.value(e.summary.first ?? 0, e.summary.metric),
                  to: mf.value(e.summary.last ?? 0, e.summary.metric),
                }),
              )}
              delta={e.summary.delta === null ? '' : mf.delta(e.summary.delta, e.summary.metric)}
              deltaSub={e.summary.deltaPct === null ? '' : `${e.summary.deltaPct > 0 ? '+' : ''}${mf.fmt.num(e.summary.deltaPct, 1)} %`}
              deltaColor={deltaColor(e.summary.delta)}
              trend={e.points.map((p) => workout.metricValue(p, e.summary.metric) ?? 0)}
              onPress={() => openExercise(e.slug)}
            />
          ))}
        </GroupedList>
      ) : null}

      {!training.isLoading || tab === 'records' ? (
        <SegmentedControl
          accessibilityLabel={t('report.tabLabel')}
          options={[
            { value: 'exercises', label: t('report.tab.exercises') },
            { value: 'muscles', label: t('report.tab.muscles') },
            { value: 'records', label: t('report.tab.records') },
          ]}
          value={tab}
          onChange={setTab}
        />
      ) : null}

      {tab === 'records' ? <RecordList onOpen={openExercise} /> : null}
      {tab !== 'records' && !training.isLoading && report.exercises.length === 0 ? (
        <EmptyCard symbol="chart.line.uptrend.xyaxis" body={t('report.empty')} />
      ) : null}

      {tab === 'exercises' && report.exercises.length > 0 ? (
        <GroupedList header={t('report.exercisesHeader', { count: report.exercises.length })} footer={t('report.metricNote')}>
          {report.exercises.map((e) => (
            <ProgressRow
              key={e.slug}
              title={names.exerciseEn(e.slug)}
              subtitle={names.exerciseSub(
                e.slug,
                t('report.sessions', { count: e.summary.sessions }),
                e.summary.last !== null ? `${t(`report.metric.${e.summary.metric}`)} ${mf.value(e.summary.last, e.summary.metric)}` : null,
              )}
              delta={e.summary.delta === null ? t('report.needTwo') : mf.delta(e.summary.delta, e.summary.metric)}
              deltaSub={
                e.summary.loadDeltaKg !== null && e.summary.metric === 'one_rm' && e.summary.loadDeltaKg !== 0
                  ? t('report.loadDelta', { value: mf.delta(e.summary.loadDeltaKg, 'load') })
                  : ''
              }
              deltaColor={deltaColor(e.summary.delta)}
              trend={e.points.map((p) => workout.metricValue(p, e.summary.metric) ?? 0)}
              onPress={() => openExercise(e.slug)}
            />
          ))}
        </GroupedList>
      ) : null}

      {tab === 'muscles' && report.muscles.length > 0 ? (
        <GroupedList header={t('report.musclesHeader')} footer={t('report.musclesFooter')}>
          {report.muscles.map((m) => (
            <ProgressRow
              key={m.muscle}
              title={names.muscle(m.muscle)}
              subtitle={t('report.comparable', { count: m.usedCount })}
              delta={signedPct(m.deltaPct!, mf.fmt.num)}
              deltaSub=""
              deltaColor={deltaColor(Math.round(m.deltaPct!))}
              trend={m.points.map((p) => p.pct)}
              onPress={() => openMuscle(m.muscle)}
            />
          ))}
        </GroupedList>
      ) : null}
      {tab === 'muscles' && report.waiting.length > 0 ? (
        <GroupedList header={t('report.waitingHeader')}>
          {report.waiting.map((m) => (
            <ListRow
              key={m.muscle}
              title={names.muscle(m.muscle)}
              value={
                m.exercises.some((e) => e.status === 'high_reps')
                  ? t('report.waitingReps')
                  : m.exercises.every((e) => e.status === 'unloaded')
                    ? t('report.waitingUnloaded')
                    : t('report.waitingExercises', { count: m.exercises.length })
              }
              onPress={() => openMuscle(m.muscle)}
            />
          ))}
        </GroupedList>
      ) : null}

      <Text variant="caption" color="tertiary">
        {t('report.disclaimer')}
      </Text>
    </Screen>
  );
}

function ProgressRow({
  title,
  subtitle,
  delta,
  deltaSub,
  deltaColor,
  trend,
  onPress,
}: {
  title: string;
  subtitle: string;
  delta: string;
  deltaSub: string;
  deltaColor: string;
  trend: readonly number[];
  onPress: () => void;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={[title, subtitle, delta, deltaSub].filter(Boolean).join(', ')}
      onPress={() => {
        haptics.selection();
        onPress();
      }}
      style={({ pressed }) => [styles.row, { opacity: pressed ? 0.7 : 1 }]}>
      <View style={styles.rowText}>
        <Text variant="body" numberOfLines={2}>
          {title}
        </Text>
        <Text variant="footnote" color="secondary" numberOfLines={3}>
          {subtitle}
        </Text>
      </View>
      <Sparkline values={trend} color={deltaColor} />
      <View style={styles.delta}>
        <Text variant="subheadline" weight="600" color={deltaColor} numberOfLines={1}>
          {delta}
        </Text>
        {deltaSub ? (
          <Text variant="caption" color="secondary" numberOfLines={1}>
            {deltaSub}
          </Text>
        ) : null}
      </View>
    </Pressable>
  );
}

function Tile({ label, value }: { label: string; value: string }) {
  const { colors } = useTheme();
  return (
    <View style={[styles.tile, { backgroundColor: colors.surfaceNested }]} accessible accessibilityLabel={`${label}: ${value}`}>
      <Text variant="metric" numberOfLines={1}>
        {value}
      </Text>
      <Text variant="caption" color="secondary" numberOfLines={1}>
        {label}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  tiles: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  tile: { flexBasis: '47%', flexGrow: 1, borderRadius: radii.inner, paddingVertical: spacing.sm, paddingHorizontal: spacing.md, gap: 2 },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    minHeight: MIN_TOUCH + 14,
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.sm,
  },
  rowText: { flex: 1, minWidth: 0, gap: 1 },
  delta: { alignItems: 'flex-end', minWidth: 72 },
});
