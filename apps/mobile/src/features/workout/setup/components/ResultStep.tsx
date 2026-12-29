/**
 * Thiết lập lịch, step 3 (WRK-40): the finished schedule on real dates before it is saved – the same
 * date rules as Lịch tập (`resolveCalendar`), with one-day changes already made and fixed sports.
 */
import { time, workout } from '@aurafit/core';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { Card, ListRow, GroupedList, SegmentedControl, SkeletonCard, Text, spacing } from '@/ui';

import { useWorkoutSessions, type ActiveProgram } from '../../api';
import { useDayOverrides, useRecurringActivities } from '../../calendar/api';
import { DayCell } from '../../calendar/components/DayCell';
import { DayViewSheet } from '../../calendar/components/DayViewSheet';
import { ProgramWeek, type WeekCalendar } from '../../calendar/components/ScheduleWeekParts';
import { toCalendarProgram } from '../../calendar/model';
import { useDayLabels } from '../../calendar/useDayLabels';
import { SPLIT_NAME, splitTag, type SplitTag } from '../../split';
import { checkSetup } from '../model';
import type { Setup } from '../useSetup';
import type { SetupStep } from './StepHeader';

const WEEK = [1, 2, 3, 4, 5, 6, 7] as const;

export function ResultStep({ setup, preview, onStep }: { setup: Setup; preview: ActiveProgram; onStep: (step: SetupStep) => void }) {
  const labels = useDayLabels();
  const { t, f } = labels;
  const { plan, today } = setup;
  const [view, setView] = useState<'week' | 'month'>('week');
  // Program weeks run from the first day, so the preview opens on the first seven days of the new schedule.
  const [weekStart, setWeekStart] = useState(plan.startsOn);
  const firstWeek = preview.startedOn;
  const [open, setOpen] = useState<string | null>(null);

  const overrides = useDayOverrides(today);
  const recurring = useRecurringActivities();
  const sessions = useWorkoutSessions(today);
  const done = (sessions.data ?? []).filter((s) => s.status === 'completed');
  const end = workout.programEnd(preview);
  const lastDate = time.addDays(time.startOfWeek(end), 6);

  const days = workout.resolveCalendar({
    program: toCalendarProgram(preview),
    from: time.startOfWeek(today),
    to: lastDate,
    today,
    done: done.map((s) => ({ id: s.id, localDate: s.localDate, plannedSessionId: s.plannedSessionId, sets: s.setCount })),
    // "Instead" changes name a session of the old program: they no longer apply.
    overrides: (overrides.data ?? []).filter((o) => o.action !== 'instead'),
    recurring: recurring.data ?? [],
  });
  const calendar: WeekCalendar = {
    byDate: new Map(days.map((d) => [d.date, d] as const)),
    sessionById: new Map(preview.sessions.map((s) => [s.id, s] as const)),
    tagBySession: new Map(preview.sessions.map((s) => [s.id, splitTag(s, preview.split)] as const)),
    done,
  };

  if (overrides.isLoading || recurring.isLoading || sessions.isLoading) return <SkeletonCard lines={6} />;

  const checks = checkSetup(plan);
  const deloads = plan.program.weeks.filter((w) => w.isDeload).map((w) => w.weekNo);
  const names = (days: readonly { tag: SplitTag }[]) => [...new Set(days.map((d) => SPLIT_NAME[d.tag]))].join(', ');
  const weeks = Array.from({ length: Math.ceil((time.diffDays(time.startOfWeek(today), lastDate) + 1) / 7) }, (_, i) =>
    time.weekDates(time.addDays(time.startOfWeek(today), i * 7))
  );

  return (
    <>
      <Card style={styles.summary}>
        <Text variant="title">{plan.source === 'own' ? t('setup.program.own') : t('setup.program.suggested')}</Text>
        <Text variant="subheadline" style={styles.num}>
          {t('setup.result.span', { count: plan.program.daysPerWeek, weeks: plan.program.totalWeeks, from: f.dayMonth(plan.startsOn), to: f.dayMonth(end) })}
        </Text>
        <Text variant="footnote" color="secondary" style={styles.num}>
          {[
            t('setup.time.range', { from: time.formatTimeOfDay(plan.startMin), to: time.formatTimeOfDay(plan.startMin + plan.windowMin) }),
            deloads.length > 0 ? t('setup.result.deload', { weeks: deloads.join(', ') }) : null,
          ]
            .filter(Boolean)
            .join(' · ')}
        </Text>
        {plan.start === 'nextWeek' ? (
          <Text variant="footnote" color="secondary">
            {t('setup.start.keep')}
          </Text>
        ) : null}
      </Card>

      {checks.emptyDays.length > 0 || checks.noLoad > 0 || checks.tooLong.length > 0 ? (
        <GroupedList header={t('setup.result.checks')}>
          {checks.emptyDays.length > 0 ? (
            <ListRow
              icon="exclamationmark.triangle.fill"
              iconTone="danger"
              title={t('setup.result.empty', { names: names(checks.emptyDays) })}
              subtitle={t('setup.result.emptySub')}
              onPress={() => onStep(1)}
            />
          ) : null}
          {checks.noLoad > 0 ? (
            <ListRow
              icon="dumbbell"
              iconTone="warning"
              title={t('setup.sessions.loadsMissing', { count: checks.noLoad })}
              subtitle={t('setup.result.noLoadSub')}
              onPress={() => onStep(1)}
            />
          ) : null}
          {checks.tooLong.length > 0 ? (
            <ListRow
              icon="clock"
              iconTone="warning"
              title={t('setup.result.long', { names: names(checks.tooLong), minutes: Math.max(...checks.tooLong.map((d) => d.minutes)) })}
              subtitle={t('setup.result.longSub', { minutes: plan.windowMin })}
              onPress={() => onStep(2)}
            />
          ) : null}
        </GroupedList>
      ) : null}

      <SegmentedControl
        accessibilityLabel={t('schedule.viewLabel')}
        options={[
          { value: 'week', label: t('schedule.viewWeek') },
          { value: 'month', label: t('setup.result.all') },
        ]}
        value={view}
        onChange={setView}
      />
      {view === 'week' ? (
        <ProgramWeek
          weekStart={weekStart}
          today={today}
          calendar={calendar}
          canPrev={weekStart > firstWeek}
          canNext={time.addDays(weekStart, 7) <= end}
          onPrev={() => setWeekStart(time.addDays(weekStart, -7))}
          onNext={() => setWeekStart(time.addDays(weekStart, 7))}
          onOpen={setOpen}
        />
      ) : (
        <View style={styles.block}>
          <Card padding={8} style={styles.grid}>
            <View style={styles.row} importantForAccessibility="no-hide-descendants" accessibilityElementsHidden>
              {WEEK.map((w) => (
                <Text key={w} variant="caption" color="secondary" align="center" style={styles.flex}>
                  {t(`weekdayShort.${w}`)}
                </Text>
              ))}
            </View>
            {weeks.map((dates) => (
              <View key={dates[0]} style={styles.row}>
                {dates.map((date) => {
                  const d = calendar.byDate.get(date);
                  if (!d) return <View key={date} style={styles.flex} />;
                  return (
                    <DayCell
                      key={date}
                      dayNumber={date.endsWith('-01') ? f.dayMonth(date) : String(Number(date.slice(8)))}
                      visual={labels.visual(d, { restTag: false, tags: calendar.tagBySession })}
                      selected={false}
                      isToday={date === today}
                      marked={d.marked}
                      dimmed={date < today || date > end}
                      height={54}
                      accessibilityLabel={labels.a11y(d, today)}
                      onPress={d.session || d.activities.length > 0 ? () => setOpen(date) : undefined}
                    />
                  );
                })}
              </View>
            ))}
          </Card>
          <Text variant="footnote" color="secondary" style={styles.pad}>
            {t('setup.result.gridHint')}
          </Text>
        </View>
      )}
      <DayViewSheet date={open} calendar={calendar} today={today} onClose={() => setOpen(null)} />
    </>
  );
}

const styles = StyleSheet.create({
  summary: { gap: spacing.xs },
  num: { fontVariant: ['tabular-nums'] },
  block: { gap: spacing.sm },
  grid: { gap: 2 },
  row: { flexDirection: 'row', gap: 2 },
  flex: { flex: 1 },
  pad: { paddingHorizontal: spacing.xs },
});
