import { workout } from '@aurafit/core';
import { StyleSheet, View } from 'react-native';

import { Button, Card, Text, radii, spacing, useTheme } from '@/ui';

import type { PlanSession } from '../../api';
import { sessionTotals } from '../model';
import type { DayLabels } from '../useDayLabels';

export interface DayDetailCardProps {
  day: workout.CalendarDay;
  today: string;
  /** Planned session of the day (exercises). */
  session: PlanSession | null;
  /** Session the plan had before the change (name for "Thay cho buổi …"). */
  baseName: string | null;
  labels: DayLabels;
  /** Program dates, for days outside it. */
  range: { from: string; to: string } | null;
  /** Train tab: today's exercises are on the today card below, so the list is left out. */
  compactToday?: boolean;
  undoing?: boolean;
  onChange: (date: string) => void;
  onUndo: (override: workout.CalendarOverride) => void;
  onSummary: (workoutId: string) => void;
  onLogPast: (date: string) => void;
  onEditRecurring: (id: string) => void;
}

type Badge = { label: string; tone: 'tint' | 'warning' | 'danger' | 'plain' };

/** Selected day under the week strip (68) and the month grid (71). */
export function DayDetailCard(p: DayDetailCardProps) {
  const { t, f, names, sportName, intensity, weekdayEvery, dayLabel } = p.labels;
  const { day } = p;
  const isToday = day.date === p.today;
  const activity = day.activities[0] ?? null;
  const future = day.date >= p.today;

  // Title + subtitle.
  let title: string;
  const subs: string[] = [];
  if (day.session) {
    title = day.session.name;
    const totals = p.session ? sessionTotals(p.session) : null;
    if (day.status === 'done') subs.push(totals ? t('calendar.sub.done', { exercises: totals.exercises, sets: totals.sets }) : t('calendar.badge.done'));
    else if (day.status === 'missed') subs.push(t('calendar.sub.missed'));
    else if (totals) subs.push(t('calendar.sub.planned', { exercises: totals.exercises, sets: totals.sets, minutes: totals.minutes }));
    if (day.lighter && day.status !== 'done') subs.push(t('calendar.sub.lighter'));
  } else if (activity) {
    title = sportName(activity.sport);
    subs.push(
      activity.minutes
        ? t('calendar.sub.sport', { minutes: f.num(activity.minutes), intensity: intensity(activity.intensity) })
        : sportName(activity.sport)
    );
    if (activity.source === 'recurring' && day.recurring) subs[0] = `${subs[0]} · ${t('calendar.sub.every', { weekday: weekdayEvery(day.recurring.weekday) })}`;
  } else if (day.status === 'done') {
    title = t('calendar.badge.done');
  } else if (day.status === 'none') {
    title = t('calendar.none');
    if (p.range) subs.push(t('calendar.sub.range', { from: f.dayMonth(p.range.from), to: f.dayMonth(p.range.to) }));
  } else {
    title = t('calendar.tag.rest');
    subs.push(t('calendar.sub.rest'));
  }
  if (day.changed && p.baseName && p.baseName !== day.session?.name) subs.push(t('calendar.sub.insteadOf', { name: p.baseName }));

  // Body.
  let body = '';
  if (day.session && activity) {
    body = t('calendar.body.alsoSport', {
      sport: sportName(activity.sport),
      minutes: activity.minutes ? f.num(activity.minutes) : '–',
    });
  } else if (day.session && p.session && !(isToday && p.compactToday) && day.status !== 'done' && day.status !== 'missed') {
    body = p.session.exercises.map((e) => names.exercise(e.exerciseSlug)).join(' · ');
  } else if (activity && activity.sport !== workout.MOBILITY) {
    const muscles = workout.sportMuscles(activity.sport, true).map((m) => names.muscle(m));
    body = muscles.length ? t('calendar.body.sportMuscles', { muscles: muscles.join(', ') }) : '';
  } else if (!day.session && day.status === 'rest') {
    body = future ? t('calendar.body.restNext') : t('calendar.body.restPast');
  }

  // Badge.
  let badge: Badge | null = null;
  if (day.marked) badge = { label: t('calendar.badge.changed'), tone: 'warning' };
  else if (day.status === 'done') badge = { label: t('calendar.badge.done'), tone: 'tint' };
  else if (day.status === 'missed') badge = { label: t('calendar.badge.missed'), tone: 'danger' };
  else if (isToday && day.session) badge = { label: t('calendar.badge.today'), tone: 'tint' };
  else if (day.session?.isDeload) badge = { label: t('calendar.badge.deload'), tone: 'plain' };
  else if (day.status === 'upcoming') badge = { label: t('calendar.badge.upcoming'), tone: 'plain' };
  else if (day.recurring) badge = { label: t('calendar.badge.fixed'), tone: 'plain' };

  // Actions.
  const actions: { key: string; title: string; onPress: () => void; loading?: boolean }[] = [];
  if (day.override) {
    const o = day.override;
    actions.push({ key: 'undo', title: t('calendar.actions.undo'), onPress: () => p.onUndo(o), loading: p.undoing });
    actions.push({ key: 'edit', title: t('calendar.actions.edit'), onPress: () => p.onChange(day.date) });
  } else {
    if (day.status === 'done' && day.doneWorkoutId) {
      const id = day.doneWorkoutId;
      actions.push({ key: 'summary', title: t('calendar.actions.summary'), onPress: () => p.onSummary(id) });
    }
    if (day.status === 'missed') actions.push({ key: 'log', title: t('calendar.actions.logPast'), onPress: () => p.onLogPast(day.date) });
    if (day.recurring) {
      const id = day.recurring.id;
      actions.push({ key: 'recurring', title: t('calendar.actions.editSport'), onPress: () => p.onEditRecurring(id) });
    }
    if (future && day.status !== 'none' && day.status !== 'done') {
      actions.push({
        key: 'change',
        title: day.session ? (isToday ? t('calendar.actions.change') : t('calendar.actions.changeDay')) : t('calendar.actions.addOrMove'),
        onPress: () => p.onChange(day.date),
      });
    }
  }

  return (
    <Card style={styles.card}>
      <View style={styles.head}>
        <Text variant="footnote" color="secondary" style={styles.flex}>
          {isToday ? `${dayLabel(day.date)} · ${t('calendar.badge.today')}` : dayLabel(day.date)}
        </Text>
        {badge ? <BadgeView badge={badge} /> : null}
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
      {actions.length > 0 ? (
        <View style={styles.actions}>
          {actions.map((a) => (
            <Button
              key={a.key}
              title={a.title}
              variant="gray"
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
});
