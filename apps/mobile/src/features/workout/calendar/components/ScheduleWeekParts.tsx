/**
 * Lịch tập – week (WRK-33, screen L1b): the suggestion card (days from the survey, the split
 * AuraFit lays on them, "Đổi ngày tập" / "Đổi giáo án"), the suggested week, and the program's
 * week with dates (tap a day → L1d). Each day row: weekday + date, a colour bar per split, the split
 * and its muscles, exercises and minutes.
 */
import { time, workout } from '@aurafit/core';
import { StyleSheet, View } from 'react-native';

import { Button, Card, Chip, MIN_TOUCH, PressScale, SymbolIcon, Text, radii, spacing, useTheme } from '@/ui';

import { useCatalogNames } from '../../catalog';
import { plannedFromTemplate } from '../../sessionLogic';
import type { SplitTag } from '../../split';
import { focusTag } from '../../suggestion';
import { useCalendarPalette, useDayLabels } from '../useDayLabels';
import type { TrainingCalendar } from '../useTrainingCalendar';

const MAX_MUSCLES = 3;

/**
 * Bar colour of a split: the month calendar's groups (useCalendarPalette), so a day has the same
 * colour in Tuần and Tháng – Push / Pull / Upper green, Legs / Lower blue, Full body purple.
 */
const GROUP: Record<SplitTag, 'upper' | 'lower' | 'full'> = {
  push: 'upper',
  pull: 'upper',
  upper: 'upper',
  legs: 'lower',
  lower: 'lower',
  full: 'full',
};

export function useSplitColor() {
  const palette = useCalendarPalette();
  const { colors } = useTheme();
  return (tag: SplitTag | null) => (tag ? palette[GROUP[tag]].solid : colors.fill);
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

/** "Gợi ý theo ngày bạn chọn khi khảo sát" with the weekday picker. */
export function SuggestionCard({
  suggestion,
  fromSurvey,
  editing,
  onToggleEditing,
  onToggleDay,
  onOpenTemplates,
}: {
  suggestion: workout.WeekSuggestion;
  /** Days come from the survey (not changed here). */
  fromSurvey: boolean;
  editing: boolean;
  onToggleEditing: () => void;
  onToggleDay: (day: number) => void;
  onOpenTemplates: () => void;
}) {
  const { t } = useDayLabels();
  const short = (d: number) => t(`weekdayShort.${d}` as 'weekdayShort.1');
  const restDays = suggestion.days.filter((d) => !d.focus).map((d) => short(d.dayOfWeek));
  const plan = suggestion.days
    .filter((d) => d.focus)
    .map((d) => t(`calendar.tag.${focusTag(d.focus!)}`))
    .join(' · ');
  const notes = [
    suggestion.usedDefault ? t('schedule.suggest.noDays') : null,
    suggestion.dropped.length ? t('schedule.suggest.dropped', { days: suggestion.dropped.map(short).join(', ') }) : null,
    suggestion.added.length ? t('schedule.suggest.added', { days: suggestion.added.map(short).join(', ') }) : null,
  ].filter(Boolean);
  return (
    <Card style={styles.card}>
      <View style={styles.headRow}>
        <SymbolIcon name="calendar" size={18} color="tint" />
        <Text variant="headline" style={styles.flex}>
          {suggestion.usedDefault ? t('schedule.suggest.titleDefault') : fromSurvey ? t('schedule.suggest.title') : t('schedule.suggest.titleEdited')}
        </Text>
      </View>
      <Text variant="subheadline" color="secondary">
        {t('schedule.suggest.body', {
          days: suggestion.weekdays.map(short).join(', '),
          count: suggestion.weekdays.length,
          plan,
          rest: restDays.join(', '),
        })}
      </Text>
      {notes.map((n) => (
        <Text key={n} variant="footnote" color="secondary">
          {n}
        </Text>
      ))}
      {editing ? (
        <View style={styles.chips} accessibilityLabel={t('schedule.suggest.pickDays')}>
          {[1, 2, 3, 4, 5, 6, 7].map((d) => (
            <Chip key={d} label={short(d)} selected={suggestion.weekdays.includes(d)} onPress={() => onToggleDay(d)} />
          ))}
        </View>
      ) : null}
      <View style={styles.actions}>
        <Button
          title={editing ? t('schedule.suggest.doneDays') : t('schedule.suggest.changeDays')}
          variant="gray"
          size="small"
          onPress={onToggleEditing}
        />
        <Button title={t('schedule.changeProgram')} variant="gray" size="small" onPress={onOpenTemplates} />
      </View>
    </Card>
  );
}

/** The suggested week (not saved yet): Monday … Sunday with the split of each day. */
export function SuggestedWeek({ suggestion }: { suggestion: workout.WeekSuggestion }) {
  const { t } = useDayLabels();
  const colorOf = useSplitColor();
  const muscles = useMuscles();
  const sessions = workout.getTemplate(suggestion.templateSlug).sessions;
  return (
    <Card padding={0} style={styles.list}>
      {suggestion.days.map((d, i) => {
        const weekday = t(`weekdayShort.${d.dayOfWeek}` as 'weekdayShort.1');
        const s = d.rotationIndex !== null ? sessions.find((x) => x.rotationIndex === d.rotationIndex) : null;
        if (!s || !d.focus) {
          return (
            <View key={d.dayOfWeek} style={i === 0 ? styles.first : null}>
              <DayRow
                weekday={weekday}
                title={t('calendar.tag.rest')}
                sub={t('schedule.suggest.restSub')}
                meta={null}
                color={colorOf(null)}
                rest
                accessibilityLabel={`${weekday}, ${t('calendar.tag.rest')}`}
              />
            </View>
          );
        }
        const tag = focusTag(d.focus);
        const planned = plannedFromTemplate(s);
        const meta = t('schedule.suggest.meta', { count: planned.length, minutes: workout.estimateSessionMinutes(planned) });
        return (
          <View key={d.dayOfWeek} style={i === 0 ? styles.first : null}>
            <DayRow
              weekday={weekday}
              title={t(`calendar.tag.${tag}`)}
              sub={muscles(planned)}
              meta={meta}
              color={colorOf(tag)}
              rest={false}
              accessibilityLabel={`${weekday}, ${t(`calendar.tag.${tag}`)}, ${muscles(planned)}, ${meta.replace('\n', ', ')}`}
            />
          </View>
        );
      })}
    </Card>
  );
}

/** The program's week with dates; a day that can still change opens L1d. */
export function ProgramWeek({
  weekStart,
  today,
  calendar,
  canPrev,
  canNext,
  onPrev,
  onNext,
  onEdit,
}: {
  weekStart: string;
  today: string;
  calendar: TrainingCalendar;
  canPrev: boolean;
  canNext: boolean;
  onPrev: () => void;
  onNext: () => void;
  onEdit: (date: string) => void;
}) {
  const labels = useDayLabels();
  const { t, f, sportName } = labels;
  const colorOf = useSplitColor();
  const muscles = useMuscles();
  const { colors } = useTheme();
  const dates = time.weekDates(weekStart);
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
          const editable = !!day && date >= today && !done;
          let title: string;
          let sub: string;
          let meta: string | null = null;
          if (session && tag) {
            title = t(`calendar.tag.${tag}`);
            sub = muscles(session.exercises);
            meta = t('schedule.suggest.meta', {
              count: session.exercises.length,
              minutes: workout.estimateSessionMinutes(session.exercises),
            });
          } else if (sport) {
            title = sportName(sport.sport);
            sub = sport.minutes ? t('schedule.sportSub', { minutes: f.num(sport.minutes) }) : '';
          } else {
            title = t('calendar.tag.rest');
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
                onPress={editable ? () => onEdit(date) : undefined}
              />
            </View>
          );
        })}
      </Card>
      <Text variant="footnote" color="secondary" style={styles.hint}>
        {t('schedule.weekHint')}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  card: { gap: spacing.sm },
  headRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  flex: { flex: 1 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.xs },
  actions: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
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
