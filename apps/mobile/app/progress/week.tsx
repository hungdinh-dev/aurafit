import { time, workout } from '@aurafit/core';
import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { WeekBodyMap } from '@/features/progress/components/WeekBodyMap';
import { WeekLoads, WeekNewExercises } from '@/features/progress/components/WeekLoads';
import { WeekDays, WeekMechanics, WeekMuscles, WeekTips, WeekTotals } from '@/features/progress/components/WeekReportSections';
import { useReportFormat } from '@/features/progress/reportFormat';
import { useWeekReport } from '@/features/progress/useWeekReport';
import { todayLocal, useCanSync } from '@/features/workout/api';
import { EmptyCard, ErrorCard, PreviewNote, PushedHeader } from '@/features/workout/components/common';
import { Button, FadeIn, MIN_TOUCH, Screen, SkeletonCard, SkeletonRows, SymbolIcon, Text, haptics, spacing } from '@/ui';

/** Weeks the arrow can go back (the sets of a year are loaded at most). */
const MAX_BACK = 52;

/**
 * Báo cáo tuần (WRK-44, board BT1c): one Monday–Sunday week against the plan and the week before –
 * muscles on the body figure, loads, new exercises, workouts, muscles, compound / isolation and hints for next week. `?week=` opens a given Monday;
 * without it Monday shows the week that just ended, other days the running one.
 */
export default function WeekReportScreen() {
  const f = useReportFormat();
  const { t } = f;
  const params = useLocalSearchParams<{ week?: string }>();
  const canSync = useCanSync();
  const today = todayLocal();
  const current = time.startOfWeek(today);
  const oldest = time.addDays(current, -7 * MAX_BACK);
  const [picked, setPicked] = useState<string | null>(() => {
    const w = params.week;
    if (!w || !time.isValidLocalDate(w)) return null;
    const monday = time.startOfWeek(w);
    return monday > current || monday < oldest ? null : monday;
  });
  const week = picked ?? workout.defaultReportWeek(today);
  const { report, tips, loads, isLoading, isError, refetch } = useWeekReport(week);
  const go = (delta: number) => {
    haptics.selection();
    setPicked(time.addDays(week, 7 * delta));
  };
  const last = time.addDays(current, -7);
  const note = t(week === current ? 'weekReport.now' : week === last ? 'weekReport.last' : 'weekReport.ago', {
    count: Math.round(time.diffDays(week, current) / 7),
  });

  return (
    <Screen title={t('weekReport.title')}>
      <PushedHeader />
      {!canSync ? <PreviewNote /> : null}
      <View style={styles.period}>
        <Arrow dir={-1} label={t('period.prev.week')} enabled={week > oldest} onPress={() => go(-1)} />
        <View style={styles.week} accessible accessibilityLiveRegion="polite">
          <Text variant="headline" align="center">
            {f.week(week)}
          </Text>
          <Text variant="footnote" color="secondary" align="center">
            {note}
          </Text>
        </View>
        <Arrow dir={1} label={t('period.next.week')} enabled={week < current} onPress={() => go(1)} />
      </View>

      {isLoading ? (
        <>
          <SkeletonCard lines={9} />
          <SkeletonCard lines={5} />
          <SkeletonRows rows={5} subtitle />
        </>
      ) : isError ? (
        <ErrorCard onRetry={refetch} />
      ) : report.totals.sessions === 0 ? (
        <EmptyCard
          symbol="calendar"
          title={t(report.running ? 'weekReport.empty.running' : 'weekReport.empty.past')}
          body={
            report.planned
              ? t(report.running ? 'weekReport.empty.runningBody' : 'weekReport.empty.pastBody', {
                  sessions: report.planned.sessions,
                  sets: report.planned.sets,
                })
              : t('weekReport.empty.noPlan')
          }>
          <View style={styles.actions}>
            {report.running ? <Button title={t('weekReport.empty.train')} onPress={() => router.navigate('/train')} /> : null}
            <Button title={t('weekReport.empty.previous', { week: f.week(time.addDays(week, -7)) })} variant="gray" onPress={() => go(-1)} />
          </View>
        </EmptyCard>
      ) : (
        <FadeIn key={week} style={styles.page}>
          <WeekBodyMap report={report} />
          <WeekTotals report={report} loads={loads.data} />
          {loads.data ? (
            <>
              <WeekLoads loads={loads.data} />
              <WeekNewExercises loads={loads.data} />
            </>
          ) : loads.isError ? (
            <ErrorCard onRetry={loads.refetch} />
          ) : (
            <SkeletonRows rows={5} subtitle />
          )}
          <WeekDays report={report} />
          <WeekMuscles report={report} />
          <WeekMechanics report={report} />
          <WeekTips tips={tips} />
          <Text variant="caption" color="secondary">
            {t('weekReport.source')}
          </Text>
        </FadeIn>
      )}
    </Screen>
  );
}

function Arrow({ dir, label, enabled, onPress }: { dir: -1 | 1; label: string; enabled: boolean; onPress: () => void }) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled: !enabled }}
      disabled={!enabled}
      onPress={onPress}
      style={({ pressed }) => [styles.arrow, { opacity: !enabled ? 0.3 : pressed ? 0.5 : 1 }]}>
      <SymbolIcon name={dir === -1 ? 'chevron.left' : 'chevron.right'} size={18} color="label" weight="semibold" />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  period: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  week: { flex: 1 },
  arrow: { width: MIN_TOUCH, height: MIN_TOUCH, alignItems: 'center', justifyContent: 'center' },
  page: { gap: 28 },
  actions: { gap: spacing.sm },
});
