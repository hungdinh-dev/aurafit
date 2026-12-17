import { workout } from '@aurafit/core';
import { router, type Href } from 'expo-router';
import { useMemo } from 'react';
import { StyleSheet, View } from 'react-native';

import { todayLocal, useActiveProgram, useCanSync } from '@/features/workout/api';
import { DayPill } from '@/features/workout/calendar/components/DayCell';
import { sessionTotals } from '@/features/workout/calendar/model';
import { useCalendarPalette, useDayLabels, type DayVisual } from '@/features/workout/calendar/useDayLabels';
import { EmptyCard, ErrorCard, PreviewNote, PushedHeader } from '@/features/workout/components/common';
import { programWeek } from '@/features/workout/plan';
import { scheduleSlots } from '@/features/workout/schedule';
import { displaySessionName, splitTag, type SplitTag } from '@/features/workout/split';
import { Button, GroupedList, ListRow, Screen, SkeletonCard, Text, spacing } from '@/ui';

const FOCUS_OF: Record<SplitTag, workout.BodyFocus> = {
  push: 'upper',
  pull: 'upper',
  upper: 'upper',
  legs: 'lower',
  lower: 'lower',
  full: 'full',
};

/**
 * Lịch tập (WRK-30, screen L1): the program, then each weekday (or rotation session) with its
 * split, session name, exercise count and minutes. A training day opens its editor (L2).
 */
export default function ScheduleScreen() {
  const labels = useDayLabels();
  const { t, weekdayLong } = labels;
  const palette = useCalendarPalette();
  const canSync = useCanSync();
  const program = useActiveProgram();
  const today = todayLocal();
  const p = program.data ?? null;
  const slots = useMemo(() => (p ? scheduleSlots(p, today) : []), [p, today]);
  const rotation = p?.scheduleMode === 'rotation';

  const pill = (tag: SplitTag): DayVisual => {
    const c = palette[FOCUS_OF[tag]];
    return { tag: t(`calendar.tag.${tag}`), bg: c.soft, fg: c.solid, border: null, dashed: false, sportDot: null };
  };

  return (
    <Screen title={t('schedule.title')}>
      <PushedHeader />
      {!canSync ? <PreviewNote text={t('schedule.preview')} /> : null}
      <Text variant="subheadline" color="secondary" style={styles.intro}>
        {t('schedule.intro')}
      </Text>

      {program.isError ? <ErrorCard onRetry={() => void program.refetch()} /> : null}

      {program.isLoading ? (
        <SkeletonCard />
      ) : !p ? (
        <EmptyCard symbol="calendar" title={t('schedule.noProgram')} body={t('schedule.noProgramBody')}>
          <Button title={t('schedule.pick')} size="medium" onPress={() => router.push('/workout/templates')} />
        </EmptyCard>
      ) : (
        <>
          <GroupedList header={t('schedule.program')}>
            <ListRow
              icon="list.bullet.rectangle"
              title={t(`split.${p.split}`)}
              subtitle={t('schedule.programRow', {
                week: programWeek(p.startedOn, today, p.totalWeeks),
                total: p.totalWeeks,
              })}
              accessibilityHint={t('schedule.changeProgram')}
              onPress={() => router.push('/workout/templates')}
            />
          </GroupedList>

          <GroupedList
            header={rotation ? t('schedule.rotation') : t('schedule.week')}
            footer={rotation ? t('schedule.rotationFooter') : t('schedule.weekFooter')}>
            {slots.map((slot) => {
              const s = slot.session;
              const title = rotation ? (s ? displaySessionName(s.name) : '') : weekdayLong(dowDate(slot.dayOfWeek ?? 1));
              if (!s) {
                return <ListRow key={slot.key} title={title} subtitle={t('schedule.restDay')} chevron={false} />;
              }
              const totals = sessionTotals(s);
              const tag = splitTag(s, p.split);
              const meta = t('schedule.dayMeta', { count: totals.exercises, minutes: totals.minutes });
              return (
                <ListRow
                  key={slot.key}
                  title={title}
                  subtitle={rotation ? meta : `${displaySessionName(s.name)} · ${meta}`}
                  trailing={
                    <View style={styles.pill}>
                      <DayPill v={pill(tag)} width={46} />
                    </View>
                  }
                  onPress={() => router.push(`/workout/schedule-day?session=${s.id}` as Href)}
                />
              );
            })}
          </GroupedList>
        </>
      )}
    </Screen>
  );
}

/** A date with this ISO weekday (2024-01-01 was a Monday), for the weekday name. */
function dowDate(dayOfWeek: number): string {
  return `2024-01-0${dayOfWeek}`;
}

const styles = StyleSheet.create({
  intro: { paddingHorizontal: spacing.xs },
  pill: { marginRight: spacing.xs },
});
