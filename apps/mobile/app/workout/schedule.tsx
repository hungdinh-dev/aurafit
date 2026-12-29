import { time, workout } from '@aurafit/core';
import { Redirect, router, useLocalSearchParams, type Href } from 'expo-router';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { todayLocal, useActiveProgram, useCanSync } from '@/features/workout/api';
import { DayViewSheet } from '@/features/workout/calendar/components/DayViewSheet';
import { MonthSection } from '@/features/workout/calendar/components/MonthSection';
import { ProgramWeek } from '@/features/workout/calendar/components/ScheduleWeekParts';
import { useDayLabels } from '@/features/workout/calendar/useDayLabels';
import { useTrainingCalendar } from '@/features/workout/calendar/useTrainingCalendar';
import { EmptyCard, ErrorCard, PreviewNote, PushedHeader } from '@/features/workout/components/common';
import { programProgress } from '@/features/workout/plan';
import { programNameKey } from '@/features/workout/split';
import { Button, GroupedList, ListRow, Screen, SegmentedControl, SkeletonCard, Text, spacing } from '@/ui';

type View_ = 'week' | 'month';

/** The hours live in the shared calendar since NOT-03; old links to them (`?view=time`) still arrive. */
export default function ScheduleRoute() {
  const { view } = useLocalSearchParams<{ view?: string }>();
  if (view === 'time') return <Redirect href={'/calendar' as Href} />;
  return <ScheduleScreen initialView={view === 'month' ? 'month' : 'week'} />;
}

/**
 * Lịch tập (WRK-30 → WRK-33 L1b / L1c → view only since WRK-40, PO 26/12): "Tuần | Tháng" of the
 * active program with the user's day changes and fixed sports. Tapping a day shows its session.
 * Nothing is changed here: "Thiết lập" opens the setup (sessions → schedule → result), changes to one
 * day are on the Train tab.
 */
function ScheduleScreen({ initialView }: { initialView: View_ }) {
  const { t, f } = useDayLabels();
  const { t: tc } = useTranslation('calendar');
  const canSync = useCanSync();
  const [view, setView] = useState<View_>(initialView);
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

  // Day details.
  const [open, setOpen] = useState<string | null>(null);

  return (
    <>
      <Screen title={t('schedule.title')}>
        <PushedHeader headerRight={() => <Button title={t('setup.open')} variant="plain" size="medium" onPress={openSetup} />} />
        {!canSync ? <PreviewNote text={t('schedule.preview')} /> : null}
        <SegmentedControl
          accessibilityLabel={t('schedule.viewLabel')}
          options={[
            { value: 'week', label: t('schedule.viewWeek') },
            { value: 'month', label: t('schedule.viewMonth') },
          ]}
          value={view}
          onChange={changeView}
        />

        {program.isError ? <ErrorCard onRetry={() => void program.refetch()} /> : null}

        {view === 'month' ? (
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

        <GroupedList>
          <ListRow icon="calendar" title={tc('shared.title')} subtitle={tc('shared.sub')} onPress={() => router.push('/calendar' as Href)} />
        </GroupedList>
      </Screen>
      <DayViewSheet date={open} calendar={calendar} today={today} onClose={() => setOpen(null)} />
    </>
  );
}

const styles = StyleSheet.create({
  block: { gap: spacing.md },
  pad: { paddingHorizontal: spacing.xs },
});
