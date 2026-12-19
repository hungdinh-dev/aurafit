import { time, workout } from '@aurafit/core';
import { router, type Href } from 'expo-router';
import { useMemo, useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { useCardioSessions } from '@/features/health/cardio';
import { Chip, FadeIn, SkeletonCard, Text, spacing } from '@/ui';

import type { TrainingCalendar } from '../useTrainingCalendar';
import { useCalendarActions } from '../useCalendarActions';
import { useDayLabels } from '../useDayLabels';
import { DayCell } from './DayCell';
import { DayDetailCard } from './DayDetailCard';
import { RecurringSportsList } from './RecurringSportsList';

/**
 * Train tab week strip (WRK-23 / WRK-29, T1b): first on the tab. Every day is tappable and shows
 * its split (Push / Pull / Legs, Upper / Lower); the card under it lists that day's exercises with
 * sets × reps and load. Today's card holds the session block (start, log buttons) given by
 * `renderToday`. "Lịch tháng" opens the month calendar, "Lịch tập" the weekly schedule (L1).
 */
export function WeekSection({
  calendar,
  today,
  meta,
  renderToday,
  selected: selectedProp,
  onSelect,
}: {
  calendar: TrainingCalendar;
  today: string;
  /** "Tuần 3/10 · Upper / Lower", null without a program. */
  meta: string | null;
  /** Today's session block inside today's card. */
  renderToday?: () => ReactNode;
  /** Selected day when the screen owns it (the Train move card follows it); else kept here. */
  selected?: string;
  onSelect?: (date: string) => void;
}) {
  const labels = useDayLabels();
  const { t, f } = labels;
  const { t: th } = useTranslation('health');
  const actions = useCalendarActions(labels);
  const [ownSelected, setOwnSelected] = useState(today);
  const selected = selectedProp ?? ownSelected;
  const setSelected = (date: string) => (onSelect ? onSelect(date) : setOwnSelected(date));
  const week = time.weekDates(today);
  // Cardio logged by hand or from a device (HIIT, run …): the calendar only knows weights
  // sessions, so a day with only cardio looked empty here while Today's move card counted it.
  const cardio = useCardioSessions(week[0]!, week[6]!);
  const loggedByDate = useMemo(() => {
    const out = new Map<string, string[]>();
    for (const c of [...(cardio.data ?? [])].reverse()) {
      const item = t('calendar.sub.loggedItem', {
        activity: th(`activity.${c.activity}` as 'activity.run'),
        minutes: f.num(Math.round(c.durationMin)),
      });
      out.set(c.localDate, [...(out.get(c.localDate) ?? []), item]);
    }
    return out;
  }, [cardio.data, t, th, f]);
  const days = week.map((d) => calendar.byDate.get(d)).filter((d): d is workout.CalendarDay => !!d);
  const day = calendar.byDate.get(week.includes(selected) ? selected : today) ?? null;
  const end = calendar.program ? workout.programEnd(calendar.program) : null;
  const isToday = (day?.date ?? today) === today;
  const editable = !!day?.session && day.status !== 'done' && day.status !== 'missed' && day.date >= today;

  return (
    <View style={styles.section}>
      <View style={styles.head}>
        <Text variant="title" accessibilityRole="header" style={styles.flex} numberOfLines={1}>
          {t('plan.week')}
        </Text>
        <Chip symbol="calendar" label={t('calendar.monthButton')} onPress={() => router.push('/workout/schedule?view=month' as Href)} />
        <Chip symbol="list.bullet.rectangle" label={t('calendar.scheduleButton')} onPress={() => router.push('/workout/schedule' as Href)} />
      </View>
      {meta ? (
        <Text variant="footnote" color="secondary" style={styles.meta} numberOfLines={1}>
          {meta}
        </Text>
      ) : null}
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
                visual={labels.visual(d, { restTag: true, tags: calendar.tagBySession })}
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
          logged={loggedByDate.get(day.date) ?? null}
          undoing={actions.undoing}
          onChange={actions.onChange}
          onUndo={actions.onUndo}
          onSummary={actions.onSummary}
          onLogPast={actions.onLogPast}
          onEditRecurring={actions.onEditRecurring}
          onEditSchedule={
            editable && day.session
              ? () => router.push(`/workout/schedule-day?session=${day.session!.id}` as Href)
              : undefined
          }>
          {isToday && renderToday ? renderToday() : null}
        </DayDetailCard>
      ) : isToday && renderToday ? (
        renderToday()
      ) : null}
    </View>
  );
}

/** "Thể thao cố định" on the Train tab (WRK-23), below the move card in T1b. */
export function FixedSportsSection({ calendar, today }: { calendar: TrainingCalendar; today: string }) {
  const labels = useDayLabels();
  const actions = useCalendarActions(labels);
  const active = calendar.recurring.filter((r) => r.endsOn === null || r.endsOn >= today);
  return (
    <RecurringSportsList items={active} labels={labels} onOpen={actions.onEditRecurring} onAdd={actions.onAddRecurring} />
  );
}

const styles = StyleSheet.create({
  section: { gap: spacing.md },
  head: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  flex: { flex: 1 },
  meta: { paddingLeft: spacing.xs, marginTop: -spacing.sm },
  strip: { flexDirection: 'row', gap: 6 },
});
