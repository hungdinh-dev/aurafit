import { workout } from '@aurafit/core';
import { router } from 'expo-router';
import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, StyleSheet, View } from 'react-native';

import { buildBars } from '@/features/progress/chart';
import { BarChart } from '@/features/progress/components/BarChart';
import { Sparkline } from '@/features/progress/components/Sparkline';
import { REPORT_RANGES, RANGE_DAYS, rangeWindow, useMetricFormat, type ReportRange } from '@/features/progress/strength';
import { BODY_ORDER } from '@/features/recovery/useRecovery';
import { useSetsCovering, useTimeZone } from '@/features/recovery/useTrainingReport';
import { todayLocal, useCanSync } from '@/features/workout/api';
import { useCatalogNames } from '@/features/workout/catalog';
import { EmptyCard, ErrorCard, LoadingCard, PreviewNote, PushedHeader } from '@/features/workout/components/common';
import { formatShortDate } from '@/features/workout/format';
import { Card, GroupedList, MIN_TOUCH, Screen, SegmentedControl, Text, haptics, radii, spacing, useTheme } from '@/ui';

type Tab = 'exercises' | 'muscles';

/**
 * Báo cáo sức mạnh – how much each exercise and each muscle went up over 4 weeks … 1 year:
 * estimated 1RM / top load per exercise, weekly sets and average strength change per muscle.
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
  const [openMuscle, setOpenMuscle] = useState<workout.MuscleCode | null>(null);
  const training = useSetsCovering(RANGE_DAYS[range]);
  const today = todayLocal();

  const report = useMemo(() => {
    const win = rangeWindow(range, today);
    const exercises = workout.exerciseProgressList(training.sets, win, tz);
    const muscles = BODY_ORDER.map((m) => workout.muscleProgress(training.sets, m, win, tz))
      .filter((m) => m.totalSets > 0)
      .sort((a, b) => b.totalSets - a.totalSets);
    const inRange = training.sets.filter((s) => {
      const d = todayLocal(new Date(s.completedAt));
      return d >= win.from && d <= win.to && workout.isWorkingSet(s);
    });
    const sessions = new Set(inRange.map((s) => s.sessionId ?? s.completedAt.slice(0, 10))).size;
    const tonnage = inRange.reduce((sum, s) => sum + workout.setTonnageKg(s), 0);
    const comparable = exercises.filter((e) => e.summary.delta !== null);
    const improved = comparable.filter((e) => (e.summary.delta ?? 0) > 0);
    const top = [...improved].sort((a, b) => (b.summary.deltaPct ?? 0) - (a.summary.deltaPct ?? 0)).slice(0, 3);
    return { win, exercises, muscles, sessions, sets: inRange.length, tonnage, comparable, improved, top };
  }, [training.sets, range, today, tz]);

  const deltaColor = (v: number | null) => (v === null || v === 0 ? colors.secondaryLabel : v > 0 ? colors.success : colors.destructive);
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
        onChange={(r) => {
          setRange(r);
          setOpenMuscle(null);
        }}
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

      {!training.isLoading && report.exercises.length === 0 ? (
        <EmptyCard symbol="chart.line.uptrend.xyaxis" body={t('report.empty')} />
      ) : null}

      {report.top.length > 0 ? (
        <GroupedList header={t('report.topHeader')}>
          {report.top.map((e) => (
            <ProgressRow
              key={e.slug}
              title={names.exercise(e.slug)}
              subtitle={t('report.topSub', {
                from: mf.value(e.summary.first ?? 0, e.summary.metric),
                to: mf.value(e.summary.last ?? 0, e.summary.metric),
              })}
              delta={e.summary.delta === null ? '' : mf.delta(e.summary.delta, e.summary.metric)}
              deltaSub={e.summary.deltaPct === null ? '' : `${e.summary.deltaPct > 0 ? '+' : ''}${mf.fmt.num(e.summary.deltaPct, 1)} %`}
              deltaColor={deltaColor(e.summary.delta)}
              trend={e.points.map((p) => workout.metricValue(p, e.summary.metric) ?? 0)}
              onPress={() => openExercise(e.slug)}
            />
          ))}
        </GroupedList>
      ) : null}

      {report.exercises.length > 0 ? (
        <SegmentedControl
          accessibilityLabel={t('report.tabLabel')}
          options={[
            { value: 'exercises', label: t('report.tab.exercises') },
            { value: 'muscles', label: t('report.tab.muscles') },
          ]}
          value={tab}
          onChange={setTab}
        />
      ) : null}

      {tab === 'exercises' && report.exercises.length > 0 ? (
        <GroupedList header={t('report.exercisesHeader', { count: report.exercises.length })} footer={t('report.metricNote')}>
          {report.exercises.map((e) => (
            <ProgressRow
              key={e.slug}
              title={names.exercise(e.slug)}
              subtitle={[
                t('report.sessions', { count: e.summary.sessions }),
                e.summary.last !== null ? `${t(`report.metric.${e.summary.metric}`)} ${mf.value(e.summary.last, e.summary.metric)}` : null,
              ]
                .filter(Boolean)
                .join(' · ')}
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

      {tab === 'muscles' && report.muscles.length > 0
        ? (() => {
            // The detail card opens right under the tapped row (accordion): the list is split in two
            // around it, so the user sees the result of the tap without scrolling to the bottom.
            const openIdx = openMuscle ? report.muscles.findIndex((m) => m.muscle === openMuscle) : -1;
            const above = openIdx >= 0 ? report.muscles.slice(0, openIdx + 1) : report.muscles;
            const below = openIdx >= 0 ? report.muscles.slice(openIdx + 1) : [];
            const row = (m: workout.MuscleProgress) => (
              <ProgressRow
                key={m.muscle}
                title={names.muscle(m.muscle)}
                subtitle={t('report.muscleSub', {
                  sets: mf.fmt.num(m.totalSets, 1),
                  perWeek: mf.fmt.num(m.totalSets / (m.weeks.length || 1), 1),
                })}
                delta={m.avgDeltaPct === null ? t('report.needTwo') : `${m.avgDeltaPct > 0 ? '+' : ''}${mf.fmt.num(m.avgDeltaPct, 1)} %`}
                deltaSub={t('report.strength')}
                deltaColor={deltaColor(m.avgDeltaPct)}
                trend={m.weeks.map((w) => w.sets)}
                selected={openMuscle === m.muscle}
                onPress={() => setOpenMuscle((cur) => (cur === m.muscle ? null : m.muscle))}
              />
            );
            return (
              <>
                <GroupedList
                  header={t('report.musclesHeader')}
                  footer={below.length ? undefined : t('report.musclesFooter')}>
                  {above.map(row)}
                </GroupedList>
                {openIdx >= 0 ? (
                  <MuscleDetail progress={report.muscles[openIdx] ?? null} onOpenExercise={openExercise} />
                ) : null}
                {below.length ? <GroupedList footer={t('report.musclesFooter')}>{below.map(row)}</GroupedList> : null}
              </>
            );
          })()
        : null}

      <Text variant="caption" color="tertiary">
        {t('report.disclaimer')}
      </Text>
    </Screen>
  );
}

function MuscleDetail({
  progress,
  onOpenExercise,
}: {
  progress: workout.MuscleProgress | null;
  onOpenExercise: (slug: string) => void;
}) {
  const { t } = useTranslation('workout');
  const { colors } = useTheme();
  const names = useCatalogNames();
  const mf = useMetricFormat();
  if (!progress) return null;
  const chart = buildBars(
    progress.weeks.map((w) => ({
      key: w.week,
      label: new Intl.DateTimeFormat(mf.fmt.language === 'vi' ? 'vi-VN' : 'en-US', { day: 'numeric', month: 'numeric' }).format(
        new Date(`${w.week}T00:00:00`)
      ),
      value: w.sets,
    })),
    10
  );
  return (
    <Card style={{ gap: spacing.md }}>
      <Text variant="title" accessibilityRole="header">
        {names.muscle(progress.muscle)}
      </Text>
      <Text variant="footnote" color="secondary">
        {t('report.weeklyChart', { total: mf.tonnage(progress.totalTonnageKg) })}
      </Text>
      <BarChart
        chart={chart}
        accessibilityLabel={progress.weeks.map((w) => `${w.week}: ${mf.fmt.num(w.sets, 1)}`).join(', ')}
      />
      <Text variant="caption" color="tertiary">
        {t('report.targetLine')}
      </Text>
      {progress.exercises.length ? (
        progress.exercises.map((e) => (
          <ProgressRow
            key={e.slug}
            nested
            title={names.exercise(e.slug)}
            subtitle={t('report.sessions', { count: e.summary.sessions })}
            delta={e.summary.delta === null ? t('report.needTwo') : mf.delta(e.summary.delta, e.summary.metric)}
            deltaSub={e.summary.last !== null ? mf.value(e.summary.last, e.summary.metric) : ''}
            deltaColor={e.summary.delta && e.summary.delta > 0 ? colors.success : e.summary.delta && e.summary.delta < 0 ? colors.destructive : colors.secondaryLabel}
            trend={e.points.map((p) => workout.metricValue(p, e.summary.metric) ?? 0)}
            onPress={() => onOpenExercise(e.slug)}
          />
        ))
      ) : (
        <Text variant="footnote" color="secondary">
          {t('report.noPrimary')}
        </Text>
      )}
    </Card>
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
  selected,
  nested,
}: {
  title: string;
  subtitle: string;
  delta: string;
  deltaSub: string;
  deltaColor: string;
  trend: readonly number[];
  onPress: () => void;
  selected?: boolean;
  nested?: boolean;
}) {
  const { colors } = useTheme();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ selected: !!selected }}
      accessibilityLabel={[title, subtitle, delta, deltaSub].filter(Boolean).join(', ')}
      onPress={() => {
        haptics.selection();
        onPress();
      }}
      style={({ pressed }) => [
        styles.row,
        nested ? styles.rowNested : null,
        {
          backgroundColor: nested ? colors.surfaceNested : selected ? colors.fill : 'transparent',
          opacity: pressed ? 0.7 : 1,
        },
      ]}>
      <View style={styles.rowText}>
        <Text variant="body" numberOfLines={2}>
          {title}
        </Text>
        <Text variant="footnote" color="secondary" numberOfLines={1}>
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
  rowNested: { borderRadius: radii.inner, paddingHorizontal: spacing.md },
  rowText: { flex: 1, minWidth: 0, gap: 1 },
  delta: { alignItems: 'flex-end', minWidth: 72 },
});
