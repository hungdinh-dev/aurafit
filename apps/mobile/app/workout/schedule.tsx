import { time, workout } from '@aurafit/core';
import { router, useLocalSearchParams, type Href } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { todayLocal, useActiveProgram, useCanSync } from '@/features/workout/api';
import { DayViewSheet } from '@/features/workout/calendar/components/DayViewSheet';
import { MonthSection } from '@/features/workout/calendar/components/MonthSection';
import { ProgramWeek } from '@/features/workout/calendar/components/ScheduleWeekParts';
import { TimeSection, TimeViewBar } from '@/features/workout/calendar/components/TimeSection';
import type { TimeSpan } from '@/features/workout/calendar/timeGrid';
import { useDayLabels } from '@/features/workout/calendar/useDayLabels';
import { useTrainingCalendar } from '@/features/workout/calendar/useTrainingCalendar';
import { EmptyCard, ErrorCard, PreviewNote, PushedHeader } from '@/features/workout/components/common';
import { programProgress } from '@/features/workout/plan';
import { programNameKey } from '@/features/workout/split';
import { Button, Screen, SegmentedControl, SkeletonCard, Text, spacing } from '@/ui';

type View_ = 'week' | 'month' | 'time';

/** Space under the page for the floating Lịch giờ bar. */
const TIME_BAR_CLEARANCE = 80;

/**
 * Lịch tập (WRK-30 → WRK-33 L1b / L1c → view only since WRK-40, PO 26/12): "Tuần | Tháng | Lịch
 * giờ" (WRK-34 L1e, `?view=time`) of the active program with the user's day changes and fixed
 * sports. Tapping a day shows its session. Nothing is changed here: "Thiết lập" opens the setup
 * (sessions → schedule → result), changes to one day are on the Train tab.
 */
export default function ScheduleScreen() {
  const { t, f } = useDayLabels();
  const canSync = useCanSync();
  const params = useLocalSearchParams<{ view?: string }>();
  const [view, setView] = useState<View_>(params.view === 'month' || params.view === 'time' ? params.view : 'week');
  const changeView = (v: View_) => {
    setView(v);
    router.setParams({ view: v });
  };
  const today = todayLocal();
  const program = useActiveProgram();
  const p = program.data ?? null;
  const openSetup = () => router.push('/workout/setup' as Href);

  // The program's week shown (from the program start to its end).
  const [weekStart, setWeekStart] = useState(() => time.startOfWeek(today));
  const calendar = useTrainingCalendar(weekStart, time.addDays(weekStart, 6), today);
  const end = p ? workout.programEnd(p) : null;
  const progress = p ? programProgress(p, today) : null;
  const canPrev = !!p && time.addDays(weekStart, -1) >= time.startOfWeek(p.startedOn);
  const canNext = !!end && time.addDays(weekStart, 7) <= end;

  // Lịch giờ (L1e): days shown and first day.
  const [span, setSpan] = useState<TimeSpan>(7);
  const [anchor, setAnchor] = useState(today);

  // Day details; the hour view can show days outside the week above.
  const [open, setOpen] = useState<string | null>(null);
  const openWeek = time.startOfWeek(open ?? weekStart);
  const openCalendar = useTrainingCalendar(openWeek, time.addDays(openWeek, 6), today);

  return (
    <>
      <Screen title={t('schedule.title')} bottomInset={view === 'time' ? TIME_BAR_CLEARANCE : 0}>
        <PushedHeader headerRight={() => <Button title={t('setup.open')} variant="plain" size="medium" onPress={openSetup} />} />
        {!canSync ? <PreviewNote text={t('schedule.preview')} /> : null}
        <SegmentedControl
          accessibilityLabel={t('schedule.viewLabel')}
          options={[
            { value: 'week', label: t('schedule.viewWeek') },
            { value: 'month', label: t('schedule.viewMonth') },
            { value: 'time', label: t('scheduleTime.view') },
          ]}
          value={view}
          onChange={changeView}
        />

        {program.isError ? <ErrorCard onRetry={() => void program.refetch()} /> : null}

        {view === 'time' ? (
          <TimeSection today={today} span={span} anchor={anchor} onAnchorChange={setAnchor} onSpanChange={setSpan} onOpenDay={setOpen} />
        ) : view === 'month' ? (
          <MonthSection today={today} />
        ) : program.isLoading ? (
          <SkeletonCard lines={6} />
        ) : p ? (
          <View style={styles.block}>
            <Text variant="subheadline" color="secondary" style={styles.pad}>
              {[
                t(programNameKey(p)),
                progress!.week > 0
                  ? t('schedule.programRow', { week: progress!.week, total: progress!.total })
                  : t('schedule.programSoon', { total: progress!.total, date: f.dayMonth(progress!.startsOn) }),
              ].join(' · ')}
            </Text>
            <ProgramWeek
              weekStart={weekStart}
              today={today}
              calendar={calendar}
              canPrev={canPrev}
              canNext={canNext}
              onPrev={() => setWeekStart(time.addDays(weekStart, -7))}
              onNext={() => setWeekStart(time.addDays(weekStart, 7))}
              onOpen={setOpen}
            />
            <Text variant="footnote" color="secondary" style={styles.pad}>
              {t('schedule.programSpan', { from: f.dayMonth(progress!.startsOn), to: f.dayMonth(end!) })}
            </Text>
          </View>
        ) : program.isError ? null : (
          <EmptyCard symbol="calendar" title={t('setup.empty.title')} body={t('setup.empty.body')}>
            <Button title={t('setup.title')} onPress={openSetup} />
          </EmptyCard>
        )}
      </Screen>
      {view === 'time' ? <TimeViewBar span={span} onSpanChange={setSpan} /> : null}
      <DayViewSheet date={open} calendar={openCalendar} today={today} onClose={() => setOpen(null)} />
    </>
  );
}

const styles = StyleSheet.create({
  block: { gap: spacing.md },
  pad: { paddingHorizontal: spacing.xs },
});
