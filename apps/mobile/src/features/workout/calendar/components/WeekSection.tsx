import { time, workout } from '@aurafit/core';
import { router, type Href } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { Chip, FadeIn, SkeletonCard, Text, spacing } from '@/ui';

import type { TrainingCalendar } from '../useTrainingCalendar';
import { useCalendarActions } from '../useCalendarActions';
import { useDayLabels } from '../useDayLabels';
import { DayCell } from './DayCell';
import { DayDetailCard } from './DayDetailCard';
import { RecurringSportsList } from './RecurringSportsList';

/**
 * Train tab week strip (WRK-23, screen 68): every day is tappable and opens its card (session,
 * sport or rest, with "Đổi lịch"), "Lịch tháng" opens the month calendar, and the fixed weekly
 * sports are listed under it.
 */
export function WeekSection({
  calendar,
  today,
  meta,
}: {
  calendar: TrainingCalendar;
  today: string;
  /** "Tuần 3/10 · Trên / Dưới", null without a program. */
  meta: string | null;
}) {
  const labels = useDayLabels();
  const { t } = labels;
  const actions = useCalendarActions(labels);
  const [selected, setSelected] = useState(today);
  const week = time.weekDates(today);
  const days = week.map((d) => calendar.byDate.get(d)).filter((d): d is workout.CalendarDay => !!d);
  const day = calendar.byDate.get(week.includes(selected) ? selected : today) ?? null;
  const activeRecurring = calendar.recurring.filter((r) => r.endsOn === null || r.endsOn >= today);
  const end = calendar.program ? workout.programEnd(calendar.program) : null;

  return (
    <View style={styles.section}>
      <View style={styles.head}>
        <Text variant="footnote" color="secondary" style={styles.meta} numberOfLines={1}>
          {meta ?? t('plan.week')}
        </Text>
        <Chip symbol="calendar" label={t('calendar.monthButton')} onPress={() => router.push('/workout/calendar' as Href)} />
      </View>
      {calendar.isLoading && days.length === 0 ? (
        <SkeletonCard />
      ) : (
        <FadeIn>
          <View style={styles.strip} accessibilityLabel={t('calendar.weekA11y')}>
            {days.map((d) => (
              <DayCell
                key={d.date}
                weekday={t(`weekdayShort.${time.isoWeekday(d.date)}` as 'weekdayShort.1')}
                dayNumber={String(Number(d.date.slice(8)))}
                visual={labels.visual(d, { restTag: true })}
                selected={d.date === (day?.date ?? today)}
                isToday={d.date === today}
                marked={d.marked}
                height={78}
                accessibilityLabel={labels.a11y(d, today)}
                onPress={() => setSelected(d.date)}
              />
            ))}
          </View>
        </FadeIn>
      )}
      {day ? (
        <DayDetailCard
          day={day}
          today={today}
          session={day.session ? (calendar.sessionById.get(day.session.id) ?? null) : null}
          baseName={day.baseSession?.name ?? null}
          labels={labels}
          range={calendar.program && end ? { from: calendar.program.startedOn, to: end } : null}
          compactToday
          undoing={actions.undoing}
          onChange={actions.onChange}
          onUndo={actions.onUndo}
          onSummary={actions.onSummary}
          onLogPast={actions.onLogPast}
          onEditRecurring={actions.onEditRecurring}
        />
      ) : null}
      <RecurringSportsList
        items={activeRecurring}
        labels={labels}
        onOpen={actions.onEditRecurring}
        onAdd={actions.onAddRecurring}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  section: { gap: spacing.md },
  head: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: spacing.sm },
  meta: { flex: 1, paddingLeft: spacing.xs },
  strip: { flexDirection: 'row', gap: 6 },
});
