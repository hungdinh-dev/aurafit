import { time, workout } from '@aurafit/core';
import { router, type Href } from 'expo-router';
import { useMemo, useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, StyleSheet, View } from 'react-native';

import { useCardioSessions } from '@/features/health/cardio';
import { FadeIn, MIN_TOUCH, SkeletonCard, Text, spacing } from '@/ui';

import type { TrainingCalendar } from '../useTrainingCalendar';
import { loggedSets } from '../model';
import { canUndo, makeUpDays, movedTo } from '../placeSession';
import { useCalendarActions } from '../useCalendarActions';
import { useDayLabels } from '../useDayLabels';
import { DayCell } from './DayCell';
import { DayDetailCard } from './DayDetailCard';
import { DayEditSheet } from './DayEditSheet';
import { HolidayLine } from './HolidayLine';
import { MakeUpSheet } from './MakeUpSheet';

/**
 * Train tab week strip (WRK-23 / WRK-29, T1b; T1h – WRK-42): first on the tab, under one line with
 * the program week and the link to Lịch tập (its week and month views). Every day is tappable and shows
 * its split (Push / Pull / Legs, Upper / Lower); the card under it lists that day's exercises with
 * sets × reps and load. Today's card holds the session block (start, log buttons) given by
 * `renderToday`; `below` sits between the strip and that card (the recovery line).
 */
export function WeekSection({
  calendar,
  today,
  meta,
  below,
  renderToday,
  selected: selectedProp,
  onSelect,
}: {
  calendar: TrainingCalendar;
  today: string;
  /** "Tuần 3/10 · Upper / Lower", null without a program. */
  meta: string | null;
  below?: ReactNode;
  /** Today's session block inside today's card; `onEdit` opens its exercises and loads. */
  renderToday?: (actions: { onEdit?: () => void }) => ReactNode;
  /** Selected day when the screen owns it (the Train move card follows it); else kept here. */
  selected?: string;
  onSelect?: (date: string) => void;
}) {
  const labels = useDayLabels();
  const { t, f } = labels;
  const { t: th } = useTranslation('health');
  const actions = useCalendarActions(labels);
  const [editDate, setEditDate] = useState<string | null>(null);
  const [makeUpDate, setMakeUpDate] = useState<string | null>(null);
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

  const onEdit =
    editable && day.session ? () => router.push(`/workout/schedule-day?session=${day.session!.id}` as Href) : undefined;

  return (
    <View style={styles.section}>
      <View style={styles.head}>
        <Text variant="footnote" color="secondary" accessibilityRole="header" style={styles.flex} numberOfLines={2}>
          {meta ?? t('plan.week')}
        </Text>
        <Pressable
          accessibilityRole="button"
          hitSlop={8}
          onPress={() => router.push('/workout/schedule' as Href)}
          style={({ pressed }) => [styles.link, { opacity: pressed ? 0.6 : 1 }]}>
          <Text variant="subheadline" weight="600" color="tint">
            {t('calendar.scheduleButton')}
          </Text>
        </Pressable>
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
      <HolidayLine from={week[0]!} to={week[6]!} labels={labels} />
      {below}
      {day ? (
        <DayDetailCard
          day={day}
          today={today}
          session={day.session ? (calendar.sessionById.get(day.session.id) ?? null) : null}
          doneSets={loggedSets(day, calendar.done)}
          baseName={day.baseSession?.name ?? null}
          movedTo={movedTo(day, calendar.overrides, calendar.sessionById)}
          labels={labels}
          range={calendar.program && end ? { from: calendar.program.startedOn, to: end } : null}
          logged={loggedByDate.get(day.date) ?? null}
          undoing={actions.undoing}
          onChange={(date) => (date === today ? actions.onChange(date) : setEditDate(date))}
          onUndo={day.override && !canUndo(day.override, calendar.overrides, calendar.byDate) ? undefined : actions.onUndo}
          onSummary={actions.onSummary}
          onLogPast={actions.onLogPast}
          onMakeUp={calendar.isReady && makeUpDays(days, day.date, today).length > 0 ? setMakeUpDate : undefined}
          onEditRecurring={actions.onEditRecurring}
          onEditSchedule={onEdit}>
          {isToday && renderToday ? renderToday({ onEdit }) : null}
        </DayDetailCard>
      ) : isToday && renderToday ? (
        renderToday({})
      ) : null}
      <DayEditSheet date={editDate} onClose={() => setEditDate(null)} today={today} />
      <MakeUpSheet date={makeUpDate} onClose={() => setMakeUpDate(null)} today={today} calendar={calendar} />
    </View>
  );
}

const styles = StyleSheet.create({
  section: { gap: spacing.sm },
  head: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  flex: { flex: 1 },
  link: { minHeight: MIN_TOUCH, justifyContent: 'center' },
  strip: { flexDirection: 'row', gap: 6 },
});
