import { time, workout } from '@aurafit/core';
import type { ReactNode } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { Button, Card, SymbolIcon, Text, radii, spacing, useTheme } from '@/ui';

import type { PlanSession } from '../../api';
import { PlanExerciseList } from '../../components/PlanExerciseList';
import { displaySessionName } from '../../split';
import { sessionTotals } from '../model';
import { clockToMin } from '../timeGrid';
import type { DayLabels } from '../useDayLabels';

export interface DayDetailCardProps {
  day: workout.CalendarDay;
  today: string;
  /** Planned session of the day (exercises). */
  session: PlanSession | null;
  /** Sets logged in the workout of a done day (`loggedSets`). */
  doneSets: number | null;
  /** Session the plan had before the change (name for "Thay cho buổi …"). */
  baseName: string | null;
  /** The day's session was made up or moved in one change: its name and new day ("Đã dời Upper sang …"). */
  movedTo?: { name: string; date: string } | null;
  labels: DayLabels;
  /** Program dates, for days outside it. */
  range: { from: string; to: string } | null;
  /** Cardio logged that day ("HIIT 60 phút"), from `health_samples` – not part of the program. */
  logged?: readonly string[] | null;
  /** Train tab: today's exercises are on the today card below, so the list is left out. */
  compactToday?: boolean;
  undoing?: boolean;
  /** Without `onChange` the card is for viewing only (Lịch tập, WRK-40): no change, undo or sport edit. */
  onChange?: (date: string) => void;
  onUndo?: (override: workout.CalendarOverride) => void;
  onSummary: (workoutId: string) => void;
  onLogPast: (date: string) => void;
  /** "Tập bù" on a missed day (WRK-47); left out when the week has no day left for it. */
  onMakeUp?: (date: string) => void;
  onEditRecurring?: (id: string) => void;
  /**
   * Train tab, today: the session block (time, exercises, start, its own actions) inside this card.
   * The card then leaves out what the block shows and keeps undo in its head.
   */
  children?: ReactNode;
  /** "Sửa bài và mức tạ" (WRK-29) under a planned session. */
  onEditSchedule?: () => void;
}

type Badge = { label: string; tone: 'tint' | 'warning' | 'danger' | 'plain' };

/** Selected day under the week strip (68) and the month grid (71). */
export function DayDetailCard(p: DayDetailCardProps) {
  const { t, f, names, sportName, intensity, weekdayEvery, dayLabel, holidayName } = p.labels;
  const { day } = p;
  const isToday = day.date === p.today;
  const holiday = time.holidayOn(day.date);
  const activity = day.activities[0] ?? null;
  const future = day.date >= p.today;
  const logged = p.logged && p.logged.length > 0 ? p.logged : null;
  // A day with only logged cardio (no weights session, no planned sport) counts as trained.
  const cardioOnly = !!logged && !day.session && !activity && day.status !== 'done';

  // Title + subtitle.
  let title: string;
  const subs: string[] = [];
  if (day.session) {
    title = displaySessionName(day.session.name);
    const totals = p.session ? sessionTotals(p.session) : null;
    if (day.status === 'done') subs.push(p.doneSets === null ? t('calendar.badge.done') : t('calendar.sub.done', { count: p.doneSets }));
    else if (day.status === 'missed') subs.push(t('calendar.sub.missed'));
    else if (totals && !p.children) {
      const start = clockToMin(p.session?.startTime);
      const planned = t('calendar.sub.planned', { exercises: totals.exercises, sets: totals.sets, minutes: totals.minutes });
      subs.push(start === null ? planned : `${time.formatTimeOfDay(start)} · ${planned}`);
    }
    if (day.lighter && day.status !== 'done') subs.push(t('calendar.sub.lighter'));
  } else if (activity) {
    title = sportName(activity.sport);
    subs.push(
      activity.minutes
        ? t('calendar.sub.sport', { minutes: f.num(activity.minutes), intensity: intensity(activity.intensity) })
        : sportName(activity.sport)
    );
    if (activity.source === 'recurring' && day.recurring) subs[0] = `${subs[0]} · ${t('calendar.sub.every', { weekday: weekdayEvery(day.recurring.weekday) })}`;
  } else if (day.status === 'done' || cardioOnly) {
    title = t('calendar.badge.done');
  } else if (day.status === 'none') {
    title = p.range ? t('calendar.none') : t('plan.noProgram');
    if (p.range) subs.push(t('calendar.sub.range', { from: f.dayMonth(p.range.from), to: f.dayMonth(p.range.to) }));
  } else {
    title = t('calendar.tag.rest');
    subs.push(
      p.movedTo
        ? t('calendar.sub.movedTo', { name: displaySessionName(p.movedTo.name), day: dayLabel(p.movedTo.date) })
        : t('calendar.sub.rest')
    );
  }
  if (logged) subs.push(t('calendar.sub.logged', { list: logged.join(' · ') }));
  if (day.changed && !p.movedTo && p.baseName && p.baseName !== day.session?.name) subs.push(t('calendar.sub.insteadOf', { name: displaySessionName(p.baseName) }));

  // Body.
  let body = '';
  if (day.session && activity) {
    body = t('calendar.body.alsoSport', {
      sport: sportName(activity.sport),
      minutes: activity.minutes ? f.num(activity.minutes) : '–',
    });
  } else if (activity && activity.sport !== workout.MOBILITY) {
    const muscles = workout.sportMuscles(activity.sport, true).map((m) => names.muscle(m));
    body = muscles.length ? t('calendar.body.sportMuscles', { muscles: muscles.join(', ') }) : '';
  } else if (!day.session && day.status === 'rest' && !cardioOnly) {
    body = future ? t('calendar.body.restNext') : t('calendar.body.restPast');
  }

  // Exercises with sets × reps and load (WRK-29); today's are in `children` on the Train tab.
  const list =
    day.session && p.session && !p.children && !(isToday && p.compactToday) && day.status !== 'done' && day.status !== 'missed'
      ? p.session.exercises
      : null;

  // Badge: only what the date and the title do not say already.
  let badge: Badge | null = null;
  if (day.marked) badge = { label: t('calendar.badge.changed'), tone: 'warning' };
  else if (day.status === 'done' || cardioOnly) badge = { label: t('calendar.badge.done'), tone: 'tint' };
  else if (day.status === 'missed') badge = { label: t('calendar.badge.missed'), tone: 'danger' };
  else if (day.session?.isDeload) badge = { label: t('calendar.badge.deload'), tone: 'plain' };
  else if (day.recurring) badge = { label: t('calendar.badge.fixed'), tone: 'plain' };

  // Actions.
  const actions: { key: string; title: string; onPress: () => void; loading?: boolean }[] = [];
  const { onChange, onUndo, onEditRecurring, onMakeUp } = p;
  const inBlock = !!p.children;
  const undo = day.override && onChange && onUndo ? day.override : null;
  if (undo && onUndo && onChange && !inBlock) {
    actions.push({ key: 'undo', title: t('calendar.actions.undo'), onPress: () => onUndo(undo), loading: p.undoing });
    // A past day cannot take another session; its change can still be undone.
    if (future) actions.push({ key: 'edit', title: t('calendar.actions.edit'), onPress: () => onChange(day.date) });
  } else {
    if (day.status === 'done' && day.doneWorkoutId) {
      const id = day.doneWorkoutId;
      actions.push({ key: 'summary', title: t('calendar.actions.summary'), onPress: () => p.onSummary(id) });
    }
    if (day.status === 'missed' && onMakeUp) actions.push({ key: 'makeUp', title: t('calendar.actions.makeUp'), onPress: () => onMakeUp(day.date) });
    if (day.status === 'missed') actions.push({ key: 'log', title: t('calendar.actions.logPast'), onPress: () => p.onLogPast(day.date) });
    if (day.recurring && onEditRecurring) {
      const id = day.recurring.id;
      actions.push({ key: 'recurring', title: t('calendar.actions.editSport'), onPress: () => onEditRecurring(id) });
    }
    if (!inBlock && onChange && future && day.status !== 'none' && day.status !== 'done') {
      actions.push({
        key: 'change',
        title: day.session ? t('calendar.actions.changeDay') : t('calendar.actions.addOrMove'),
        onPress: () => onChange(day.date),
      });
    }
  }

  return (
    <Card style={styles.card}>
      <View style={styles.head}>
        <Text variant="footnote" color="secondary" style={styles.flex}>
          {[dayLabel(day.date), isToday ? t('calendar.badge.today') : null, holiday ? holidayName(holiday.code) : null].filter(Boolean).join(' · ')}
        </Text>
        {inBlock && undo && onUndo ? (
          <Button title={t('calendar.actions.undo')} variant="plain" size="small" loading={p.undoing} onPress={() => onUndo(undo)} />
        ) : badge ? (
          <BadgeView badge={badge} />
        ) : null}
      </View>
      <View style={styles.titles} accessible accessibilityLiveRegion="polite">
        <Text variant="title">{title}</Text>
        {subs.map((s) => (
          <Text key={s} variant="subheadline" color="secondary">
            {s}
          </Text>
        ))}
      </View>
      {body ? (
        <Text variant="subheadline" color="secondary">
          {body}
        </Text>
      ) : null}
      {list && list.length > 0 ? <PlanExerciseList exercises={list} /> : null}
      {p.children}
      {p.onEditSchedule && day.session && !inBlock ? <EditLink label={t('schedule.editDay')} onPress={p.onEditSchedule} /> : null}
      {actions.length > 0 ? (
        <View style={styles.actions}>
          {actions.map((a) => (
            <Button
              key={a.key}
              title={a.title}
              variant="plain"
              size="medium"
              loading={a.loading}
              onPress={a.onPress}
              style={styles.flex}
            />
          ))}
        </View>
      ) : null}
    </Card>
  );
}

function EditLink({ label, onPress }: { label: string; onPress: () => void }) {
  const { colors } = useTheme();
  return (
    <Pressable
      accessibilityRole="button"
      onPress={onPress}
      hitSlop={8}
      style={({ pressed }) => [styles.edit, pressed ? { opacity: 0.6 } : null]}>
      <SymbolIcon name="slider.horizontal.3" size={15} color={colors.tintText} />
      <Text variant="subheadline" weight="600" color="tint">
        {label}
      </Text>
    </Pressable>
  );
}

function BadgeView({ badge }: { badge: Badge }) {
  const { palette } = useBadgeColors();
  const c = palette[badge.tone];
  return (
    <View style={[styles.badge, { backgroundColor: c.bg }]}>
      <Text variant="caption" weight="600" style={{ color: c.fg }}>
        {badge.label}
      </Text>
    </View>
  );
}

function useBadgeColors() {
  const { colors } = useTheme();
  return {
    palette: {
      tint: { bg: colors.tintSoft, fg: colors.tintText },
      warning: { bg: colors.warningSoft, fg: colors.warning },
      danger: { bg: colors.destructiveSoft, fg: colors.destructive },
      plain: { bg: colors.fill, fg: colors.secondaryLabel },
    },
  };
}

const styles = StyleSheet.create({
  card: { gap: spacing.sm + 2 },
  head: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, minHeight: 24 },
  flex: { flex: 1 },
  titles: { gap: 2 },
  badge: { height: 24, paddingHorizontal: 9, borderRadius: radii.pill, alignItems: 'center', justifyContent: 'center' },
  actions: { flexDirection: 'row', gap: spacing.sm, flexWrap: 'wrap' },
  edit: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, minHeight: 44 },
});
