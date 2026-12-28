/**
 * "Tập" part of the Tiến độ tab (PRG-11, board TD1b): the weekly report, muscle recovery and readiness, the 30-day numbers
 * with their detail sheets, the 30-day calendar / volume card, this week against last week, the
 * strength report and the muscle map. Moved here from the Train tab, which now only plans and starts
 * the session (WRK-42).
 */
import { router, type Href } from 'expo-router';
import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { useTodayReadiness } from '@/features/coach/useTodayReadiness';
import { WeekReportCard } from '@/features/progress/components/WeekReportCard';
import { RecoveryHero } from '@/features/recovery/components/RecoveryHero';
import { todayLocal, useActiveProgram } from '@/features/workout/api';
import { useCatalogNames } from '@/features/workout/catalog';
import { ErrorCard } from '@/features/workout/components/common';
import { BottomSheet, GlassButton, GroupedList, ListRow, SkeletonText, Text, spacing } from '@/ui';

import { useTrainFormat } from '../format';
import { calendarGrid, pctChange } from '../stats';
import { useTrainStats } from '../useTrainStats';
import { StatGrid, type SheetKind, type StatItem } from './StatGrid';
import { Train30Card } from './Train30Card';
import { TrainSheetBody, useSheetTitle } from './TrainSheet';

export function TrainProgress() {
  const { t } = useTranslation('workout');
  const names = useCatalogNames();
  const fmt = useTrainFormat();
  const today = todayLocal();
  const program = useActiveProgram();
  const readiness = useTodayReadiness(today);
  const train = useTrainStats(program.data);
  const { stats, weight, schedule } = train;

  const [sheet, setSheetState] = useState<SheetKind | null>(null);
  // The last opened sheet stays rendered while it slides out after closing.
  const [shownSheet, setShownSheet] = useState<SheetKind>('workouts');
  const setSheet = (kind: SheetKind | null) => {
    if (kind) setShownSheet(kind);
    setSheetState(kind);
  };
  const sheetTitle = useSheetTitle(shownSheet);

  const cur = stats.current;
  const prev = stats.previous;
  const top = stats.lifts.top;
  const minutes = cur.gymMinutes + cur.cardioMinutes;
  const stat = (key: SheetKind, value: string, label: string, delta: string | null, loading = train.isLoading): StatItem => ({
    key,
    value: loading ? null : value,
    label,
    a11y: loading
      ? label
      : delta
        ? t('train.tile.a11y', { value, label, delta })
        : t('train.tile.a11yNoDelta', { value, label }),
  });
  const change = (now: number | null, before: number | null) => {
    const p = pctChange(now, before);
    return p === null ? null : fmt.pct(p);
  };
  const items: StatItem[] = [
    stat('workouts', fmt.int(cur.trainingDays), t('train.tile.workouts'), change(cur.trainingDays, prev.trainingDays)),
    stat('sets', fmt.int(cur.workingSets), t('train.tile.sets'), change(cur.workingSets, prev.workingSets)),
    stat('volume', fmt.tonnes(cur.tonnageKg), t('train.tile.volume'), change(cur.tonnageKg, prev.tonnageKg)),
    stat('hours', fmt.hours(minutes), t('train.tile.hours'), change(minutes, prev.gymMinutes + prev.cardioMinutes)),
    stat('kcal', cur.kcal === null ? '–' : fmt.int(cur.kcal), t('train.tile.kcal'), change(cur.kcal, prev.kcal), train.kcalLoading),
    stat(
      'top',
      top ? `~${fmt.int(top.oneRmKg)}` : '–',
      top ? t('train.tile.top', { exercise: names.exerciseEn(top.slug) }) : t('train.tile.topNone'),
      top && top.deltaKg !== null ? fmt.kgDelta(top.deltaKg) : null
    ),
  ];

  const cells = useMemo(() => calendarGrid(stats.days, today), [stats.days, today]);
  const summary = `${t('train.calendar.days', { days: fmt.int(cur.trainingDays) })}${
    schedule.daysPerWeek ? ` · ${t('train.calendar.schedule', { count: schedule.daysPerWeek })}` : ''
  }`;
  const thisWeekKg = stats.weeks.at(-1)?.tonnageKg ?? 0;
  const lastWeekKg = stats.weeks.at(-2)?.tonnageKg ?? 0;
  const pending = <SkeletonText variant="headline" width={56} />;

  return (
    <View style={styles.wrap}>
      <WeekReportCard />

      <RecoveryHero
        readiness={{ loading: readiness.isLoading, score: readiness.result.score, band: readiness.result.band }}
      />

      {train.isError ? <ErrorCard onRetry={train.refetch} /> : null}

      <View style={styles.section}>
        <View style={styles.head}>
          <Text variant="title" accessibilityRole="header" style={styles.flex}>
            {t('train.period')}
          </Text>
          {train.isLoading ? (
            <SkeletonText variant="footnote" width={110} />
          ) : (
            <Text variant="footnote" color="secondary">
              {summary}
            </Text>
          )}
        </View>
        <StatGrid items={items} onOpen={setSheet} />
        {!train.isLoading && !stats.hasData ? (
          <Text variant="footnote" color="secondary">
            {t('train.empty')}
          </Text>
        ) : null}
      </View>

      <Train30Card
        volume={train.volume}
        cells={cells}
        loading={train.isLoading}
        kcalLoading={train.kcalLoading}
        calendarA11y={t('train.calendar.a11y', { days: cur.trainingDays, missed: stats.missed.count })}
        onOpenCalendar={() => setSheet('workouts')}
        fmt={fmt}
      />

      <GroupedList plain>
        <ListRow
          title={t('train.week.volume')}
          subtitle={train.isLoading ? undefined : t('train.week.volumeLast', { value: fmt.tonnes(lastWeekKg) })}
          value={train.isLoading ? undefined : t('train.week.tonnes', { value: fmt.tonnes(thisWeekKg) })}
          trailing={train.isLoading ? pending : undefined}
          chevron
          onPress={() => setSheet('volume')}
        />
        <ListRow
          title={t('train.week.sets')}
          subtitle={train.isLoading ? undefined : t('train.week.setsLast', { value: fmt.int(stats.thisWeek.sameDaysLastWeek) })}
          value={train.isLoading ? undefined : fmt.int(stats.thisWeek.workingSets)}
          trailing={train.isLoading ? pending : undefined}
          chevron
          onPress={() => setSheet('sets')}
        />
        <ListRow
          title={t('plan.links.report')}
          subtitle={
            top
              ? t('train.week.topLift', { exercise: names.exerciseEn(top.slug), load: fmt.one(top.loadKg), reps: top.reps })
              : t('report.entrySubtitle')
          }
          onPress={() => router.push('/progress/strength')}
        />
        <ListRow title={t('plan.links.map')} subtitle={t('recovery.mapSubtitle')} onPress={() => router.push('/recovery/map')} />
      </GroupedList>

      <BottomSheet
        visible={sheet !== null}
        onClose={() => setSheet(null)}
        title={sheetTitle}
        maxHeight={0.86}
        headerRight={<GlassButton symbol="xmark" size={36} accessibilityLabel={t('state.close')} onPress={() => setSheet(null)} />}>
        <TrainSheetBody
          kind={shownSheet}
          stats={stats}
          weight={weight}
          schedule={schedule}
          fmt={fmt}
          onNavigate={(href: Href) => {
            setSheet(null);
            router.push(href);
          }}
        />
      </BottomSheet>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: spacing.section },
  section: { gap: spacing.md },
  head: { flexDirection: 'row', alignItems: 'baseline', gap: spacing.sm },
  flex: { flex: 1, minWidth: 0 },
});
