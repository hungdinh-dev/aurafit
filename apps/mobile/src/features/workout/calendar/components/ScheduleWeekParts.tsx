/**
 * Lịch tập – week (WRK-33 L1b, view only since WRK-40): the program's week with dates, used by Lịch
 * tập and by the preview of Thiết lập lịch. Each day row: weekday + date, a colour bar per split, the
 * split with its start time and muscles, exercises and minutes. Tapping a day opens its details.
 */
import { time, workout } from '@aurafit/core';
import { StyleSheet, View } from 'react-native';

import { Card, MIN_TOUCH, PressScale, SymbolIcon, Text, radii, spacing, useTheme } from '@/ui';

import { useCatalogNames } from '../../catalog';
import { SPLIT_NAME, type SplitTag } from '../../split';
import { useCalendarPalette, useDayLabels } from '../useDayLabels';
import { clockToMin } from '../timeGrid';
import type { TrainingCalendar } from '../useTrainingCalendar';
import { HolidayLine } from './HolidayLine';

const MAX_MUSCLES = 3;

/**
 * Bar colour of a split: the month calendar's groups (useCalendarPalette), so a day has the same
 * colour in Tuần and Tháng – Push / Pull / Upper green, Legs / Lower blue, Full body purple.
 */
export const SPLIT_GROUP: Record<SplitTag, 'upper' | 'lower' | 'full'> = {
  push: 'upper',
  pull: 'upper',
  upper: 'upper',
  legs: 'lower',
  lower: 'lower',
  full: 'full',
  chest: 'upper',
  back: 'upper',
  shoulders: 'upper',
  arms: 'upper',
  glutes: 'lower',
  core: 'full',
};

export function useSplitColor() {
  const palette = useCalendarPalette();
  const { colors } = useTheme();
  return (tag: SplitTag | null) => (tag ? palette[SPLIT_GROUP[tag]].solid : colors.fill);
}

function useMuscles() {
  const names = useCatalogNames();
  return (exercises: readonly workout.PlannedExercise[]) =>
    [...new Set(exercises.flatMap((e) => workout.getExercise(e.exerciseSlug)?.primaryMuscle ?? []))]
      .slice(0, MAX_MUSCLES)
      .map((m) => names.muscle(m))
      .join(' · ');
}

interface DayRowProps {
  weekday: string;
  dayNumber?: string;
  title: string;
  sub: string;
  meta: string | null;
  color: string;
  rest: boolean;
  done?: boolean;
  today?: boolean;
  accessibilityLabel: string;
  onPress?: () => void;
}

function DayRow(p: DayRowProps) {
  const { colors } = useTheme();
  const body = (
    <>
      <View style={styles.date}>
        <Text variant="caption" color="secondary">
          {p.weekday}
        </Text>
        {p.dayNumber ? (
          <Text variant="headline" color={p.rest ? 'tertiary' : p.today ? 'tint' : 'label'}>
            {p.dayNumber}
          </Text>
        ) : null}
      </View>
      <View style={[styles.bar, { backgroundColor: p.color }]} />
      <View style={styles.texts}>
        <Text variant="subheadline" weight="600" color={p.rest ? 'secondary' : 'label'} numberOfLines={1}>
          {p.title}
        </Text>
        {p.sub ? (
          <Text variant="footnote" color="secondary" numberOfLines={1}>
            {p.sub}
          </Text>
        ) : null}
      </View>
      {p.done ? <SymbolIcon name="checkmark.circle.fill" size={18} color="tint" /> : null}
      {p.meta ? (
        <Text variant="caption" color="secondary" align="right" style={styles.meta}>
          {p.meta}
        </Text>
      ) : null}
      {p.onPress ? <SymbolIcon name="chevron.right" size={13} color={colors.tertiaryLabel} /> : null}
    </>
  );
  const style = [styles.row, { borderTopColor: colors.separator }];
  return p.onPress ? (
    <PressScale accessibilityRole="button" accessibilityLabel={p.accessibilityLabel} onPress={p.onPress} style={style}>
      {body}
    </PressScale>
  ) : (
    <View style={style} accessible accessibilityLabel={p.accessibilityLabel}>
      {body}
    </View>
  );
}

/** What the week list needs of a calendar (the live one, or the preview of a program not saved yet). */
export type WeekCalendar = Pick<TrainingCalendar, 'byDate' | 'sessionById' | 'tagBySession' | 'done'> &
  Partial<Pick<TrainingCalendar, 'overrides'>>;

/** The program's week with dates; a day with a session or a sport opens its details. */
export function ProgramWeek({
  weekStart,
  today,
  calendar,
  canPrev,
  canNext,
  onPrev,
  onNext,
  onOpen,
}: {
  weekStart: string; // First of the seven days shown (a Monday on Lịch tập).
  today: string;
  calendar: WeekCalendar;
  canPrev: boolean;
  canNext: boolean;
  onPrev: () => void;
  onNext: () => void;
  onOpen: (date: string) => void;
}) {
  const labels = useDayLabels();
  const { t, f, sportName } = labels;
  const colorOf = useSplitColor();
  const muscles = useMuscles();
  const { colors } = useTheme();
  const dates = Array.from({ length: 7 }, (_, i) => time.addDays(weekStart, i));
  const range = t('schedule.weekRange', { from: f.dayMonth(dates[0]!), to: f.dayMonth(dates[6]!) });
  return (
    <View style={styles.weekBlock}>
      <View style={styles.nav}>
        <PressScale
          accessibilityRole="button"
          accessibilityLabel={t('schedule.prevWeek')}
          disabled={!canPrev}
          onPress={onPrev}
          style={[styles.navBtn, { backgroundColor: colors.fill, opacity: canPrev ? 1 : 0.4 }]}>
          <SymbolIcon name="chevron.left" size={17} color="label" />
        </PressScale>
        <Text variant="headline" align="center" style={styles.flex} accessibilityRole="header" accessibilityLiveRegion="polite">
          {range}
        </Text>
        <PressScale
          accessibilityRole="button"
          accessibilityLabel={t('schedule.nextWeek')}
          disabled={!canNext}
          onPress={onNext}
          style={[styles.navBtn, { backgroundColor: colors.fill, opacity: canNext ? 1 : 0.4 }]}>
          <SymbolIcon name="chevron.right" size={17} color="label" />
        </PressScale>
      </View>
      <Card padding={0} style={styles.list}>
        {dates.map((date, i) => {
          const day = calendar.byDate.get(date) ?? null;
          const weekday = t(`weekdayShort.${time.isoWeekday(date)}` as 'weekdayShort.1');
          const dayNumber = String(Number(date.slice(8)));
          const session = day?.session ? (calendar.sessionById.get(day.session.id) ?? null) : null;
          const tag = day?.session ? (calendar.tagBySession.get(day.session.id) ?? null) : null;
          const sport = day?.activities[0] ?? null;
          const done = day?.status === 'done';
          let title: string;
          let sub: string;
          let meta: string | null = null;
          if (session && tag) {
            title = SPLIT_NAME[tag];
            const start = clockToMin(session.startTime);
            sub = [start === null ? null : time.formatTimeOfDay(start), sport ? sportName(sport.sport) : null, muscles(session.exercises)]
              .filter(Boolean)
              .join(' · ');
            meta = t('schedule.suggest.meta', {
              count: session.exercises.length,
              minutes: workout.estimateSessionMinutes(session.exercises),
            });
          } else if (sport) {
            title = sportName(sport.sport);
            sub = sport.minutes ? t('schedule.sportSub', { minutes: f.num(sport.minutes) }) : '';
          } else {
            // Trained before this program started, or on a rest day.
            title = done ? t('calendar.badge.done') : t('calendar.tag.rest');
            sub = day?.status === 'missed' ? t('calendar.badge.missed') : '';
          }
          return (
            <View key={date} style={i === 0 ? styles.first : null}>
              <DayRow
                weekday={weekday}
                dayNumber={dayNumber}
                title={title}
                sub={sub}
                meta={meta}
                color={colorOf(tag)}
                rest={!session && !sport}
                done={done}
                today={date === today}
                accessibilityLabel={day ? labels.a11y(day, today) : `${weekday} ${dayNumber}`}
                onPress={session || sport || done ? () => onOpen(date) : undefined}
              />
            </View>
          );
        })}
      </Card>
      <HolidayLine from={dates[0]!} to={dates[6]!} labels={labels} />
      <Text variant="footnote" color="secondary" style={styles.hint}>
        {t('schedule.weekHint')}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  list: { overflow: 'hidden' },
  first: { marginTop: -StyleSheet.hairlineWidth },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    minHeight: 60,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    borderTopWidth: StyleSheet.hairlineWidth,
  },
  date: { width: 30, alignItems: 'center' },
  bar: { width: 4, alignSelf: 'stretch', borderRadius: radii.pill },
  texts: { flex: 1, minWidth: 0, gap: 1 },
  meta: { fontVariant: ['tabular-nums'] },
  weekBlock: { gap: spacing.sm },
  nav: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  navBtn: { width: MIN_TOUCH, height: MIN_TOUCH, borderRadius: MIN_TOUCH / 2, alignItems: 'center', justifyContent: 'center' },
  hint: { paddingHorizontal: spacing.xs },
});
