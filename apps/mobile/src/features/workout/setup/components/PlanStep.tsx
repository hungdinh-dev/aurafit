/**
 * Thiết lập lịch, step 2 (WRK-40): the week as a calendar, then its three inputs – training days
 * (from the survey), the program (own or AuraFit's), and the training window with fixed sports.
 */
import { time, workout } from '@aurafit/core';
import { router, type Href } from 'expo-router';
import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { Button, Card, Chip, GroupedList, ListRow, Text, dialog, haptics, spacing, useTheme } from '@/ui';

import { useRecurringActivities } from '../../calendar/api';
import { RecurringSportsList } from '../../calendar/components/RecurringSportsList';
import { useCalendarActions } from '../../calendar/useCalendarActions';
import { useDayLabels } from '../../calendar/useDayLabels';
import { SPLIT_NAME, focusTag } from '../../split';
import { useWorkoutStore } from '../../store';
import { PLACE_KINDS } from '../../train/components/PlaceSheet';
import { REMIND_MIN, nextMonday, type ProgramSource, type SetupPlan, type SetupStart } from '../model';
import { useSetupStore } from '../store';
import type { Setup } from '../useSetup';
import { DaySheet } from './DaySheet';
import { TimeWindowSheet } from './TimeWindowSheet';
import { WeekBoard } from './WeekBoard';

const WEEK = [1, 2, 3, 4, 5, 6, 7] as const;

export function PlanStep({ setup }: { setup: Setup }) {
  const labels = useDayLabels();
  const { t, names, dayLabel } = labels;
  const { plan, sessions, surveyDays, today, program } = setup;
  const actions = useCalendarActions(labels);
  const recurring = useRecurringActivities();
  const sports = (recurring.data ?? []).filter((r) => r.endsOn === null || r.endsOn >= today);
  const { setWeekdays, setSource, setStart } = useSetupStore.getState();
  const kind = useWorkoutStore((s) => s.profileKind);
  const setKind = useWorkoutStore((s) => s.setProfileKind);
  const [day, setDay] = useState<number | null>(null);
  const [timeOpen, setTimeOpen] = useState(false);

  const short = (d: number) => t(`weekdayShort.${d as 1}`);
  const list = (days: readonly number[]) => days.map(short).join(', ');
  const toggleDay = (d: number) => {
    const on = plan.weekdays.includes(d);
    // A program needs at least one training day.
    if (on && plan.weekdays.length === 1) return;
    setWeekdays(on ? plan.weekdays.filter((x) => x !== d) : [...plan.weekdays, d]);
  };
  const survey = workout.normalizeWeekdays(surveyDays);
  const sameAsSurvey = workout.sameWeekdays(survey, plan.weekdays);
  const suggested = plan.source === 'suggested';
  const dayNotes = [
    survey.length === 0 ? t('setup.days.noSurvey') : sameAsSurvey ? t('setup.days.fromSurvey') : t('setup.days.survey', { days: list(survey) }),
    suggested && plan.suggestion.dropped.length > 0 ? t('schedule.suggest.dropped', { days: list(plan.suggestion.dropped) }) : null,
    suggested && plan.suggestion.added.length > 0 ? t('schedule.suggest.added', { days: list(plan.suggestion.added) }) : null,
  ].filter((n): n is string => n !== null);

  const choosePlace = async () => {
    const next = await dialog.choose({
      title: t('schedule.defaults.place'),
      options: PLACE_KINDS.map((k) => ({ label: t(`equipmentKind.${k}`), value: k })),
      cancelLabel: t('state.cancel'),
    });
    if (next) {
      haptics.selection();
      setKind(next);
    }
  };
  const chooseSource = (source: ProgramSource) => {
    haptics.selection();
    setSource(source);
  };
  const chooseStart = (start: SetupStart) => {
    haptics.selection();
    setStart(start);
  };
  const order = (tags: readonly string[]) => tags.join(' · ');
  const suggestedTags = plan.suggestion.days.flatMap((d) => (d.focus ? [SPLIT_NAME[focusTag(d.focus)]] : []));
  const composed = sessions.filter((s) => s.exercises.length > 0).map((s) => SPLIT_NAME[s.split]);
  // Added sessions are never laid out by themselves: say so until a day has them.
  const unplaced = suggested
    ? []
    : sessions
        .filter((s) => (workout.EXTRA_SPLITS as readonly string[]).includes(s.split) && !plan.days.some((d) => d.split === s.split))
        .map((s) => SPLIT_NAME[s.split]);
  const window = t('setup.time.range', {
    from: time.formatTimeOfDay(plan.startMin),
    to: time.formatTimeOfDay(plan.startMin + plan.windowMin),
  });

  return (
    <>
      <View style={styles.block}>
        <Text variant="title" accessibilityRole="header">
          {t('setup.week.title')}
        </Text>
        <Text variant="subheadline" color="secondary" style={styles.pad}>
          {t('setup.start.from', { date: plan.start === 'today' ? t('setup.start.todayShort') : dayLabel(plan.startsOn) })}
        </Text>
        <WeekBoard plan={plan} recurring={sports} onDay={setDay} />
        <Text variant="footnote" color="secondary" style={styles.pad}>
          {t('setup.week.hint')}
        </Text>
        {unplaced.length > 0 ? (
          <Text variant="footnote" color="warning" style={styles.pad}>
            {t('setup.week.unplaced', { names: unplaced.join(', ') })}
          </Text>
        ) : null}
        <SportClashes plan={plan} sports={sports} />
      </View>

      <View style={styles.block}>
        <Text variant="headline" accessibilityRole="header" style={styles.pad}>
          {t('setup.days.title')}
        </Text>
        <Card style={styles.card}>
          <View style={styles.chips} accessibilityLabel={t('schedule.suggest.pickDays')}>
            {WEEK.map((d) => (
              <Chip key={d} label={short(d)} selected={plan.weekdays.includes(d)} onPress={() => toggleDay(d)} style={styles.dayChip} />
            ))}
          </View>
          {dayNotes.map((n) => (
            <Text key={n} variant="footnote" color="secondary">
              {n}
            </Text>
          ))}
          {survey.length > 0 && !sameAsSurvey ? (
            <Button title={t('setup.days.useSurvey')} variant="gray" size="small" onPress={() => setWeekdays(survey)} style={styles.start} />
          ) : null}
        </Card>
      </View>

      <View style={styles.block}>
        <Text variant="headline" accessibilityRole="header" style={styles.pad}>
          {t('setup.program.title')}
        </Text>
        <Card padding={0} style={styles.options}>
          <SourceRow
            on={!suggested}
            title={t('setup.program.own')}
            sub={composed.length > 0 ? t('setup.program.ownSub', { sessions: order(composed) }) : t('setup.program.ownEmpty')}
            onPress={() => chooseSource('own')}
          />
          <SourceRow
            divider
            on={suggested}
            title={t('setup.program.suggested')}
            sub={t('setup.program.suggestedSub', { name: names.templateName(plan.suggestion.templateSlug), sessions: order(suggestedTags) })}
            onPress={() => chooseSource('suggested')}
          />
        </Card>
        <Button title={t('setup.program.templates')} variant="plain" size="small" onPress={() => router.push('/workout/templates')} style={styles.start} />
      </View>

      <View style={styles.block}>
        <Text variant="headline" accessibilityRole="header" style={styles.pad}>
          {t('setup.time.section')}
        </Text>
        <GroupedList>
          <ListRow
            icon="clock"
            title={t('setup.time.title')}
            subtitle={plan.remind ? t('scheduleTime.sheet.remind', { minutes: REMIND_MIN }) : t('setup.time.noRemind')}
            value={window}
            onPress={() => setTimeOpen(true)}
          />
        </GroupedList>
      </View>
      <RecurringSportsList items={sports} labels={labels} onOpen={actions.onEditRecurring} onAdd={actions.onAddRecurring} />

      <View style={styles.block}>
        <Text variant="headline" accessibilityRole="header" style={styles.pad}>
          {t('setup.start.title')}
        </Text>
        <Card padding={0} style={styles.options}>
          <SourceRow
            on={plan.start === 'nextWeek'}
            title={t('setup.start.nextWeek', { date: dayLabel(nextMonday(today)) })}
            sub={program ? t('setup.start.nextWeekSub') : t('setup.start.nextWeekEmpty')}
            onPress={() => chooseStart('nextWeek')}
          />
          <SourceRow
            divider
            on={plan.start === 'today'}
            title={t('setup.start.today', { date: dayLabel(today) })}
            sub={program ? t('setup.start.todaySub') : t('setup.start.todayEmpty')}
            onPress={() => chooseStart('today')}
          />
        </Card>
      </View>

      <GroupedList header={t('schedule.defaults.title')}>
        <ListRow icon="dumbbell" title={t('schedule.defaults.place')} value={t(`equipmentKind.${kind}`)} onPress={() => void choosePlace()} />
        <ListRow
          icon="arrow.triangle.2.circlepath"
          title={t('schedule.defaults.missed')}
          value={t('templates.mode.weekday')}
          accessibilityHint={t('setup.program.templates')}
          onPress={() => router.push('/workout/templates')}
        />
        <ListRow icon="dumbbell" title={t('plan.gear')} onPress={() => router.push('/workout/gym' as Href)} />
      </GroupedList>

      <DaySheet day={day} plan={plan} sessions={sessions} onClose={() => setDay(null)} />
      <TimeWindowSheet visible={timeOpen} plan={plan} onClose={() => setTimeOpen(false)} />
    </>
  );
}

/** What happens to a session on the weekday of a fixed sport. */
function SportClashes({ plan, sports }: { plan: SetupPlan; sports: readonly workout.RecurringActivity[] }) {
  const { t, sportName, weekdayEvery } = useDayLabels();
  // The weekday opens the sentence.
  const upper = (s: string) => s.charAt(0).toLocaleUpperCase() + s.slice(1);
  const clashes = sports.flatMap((r) => {
    const day = plan.days.find((d) => d.dayOfWeek === r.weekday);
    return day ? [{ r, day }] : [];
  });
  return clashes.map(({ r, day }) => (
    <Text key={r.id} variant="footnote" color={r.action === 'replace' || r.action === 'shift' ? 'warning' : 'secondary'} style={styles.pad}>
      {t(`setup.clash.${r.action}`, { weekday: upper(weekdayEvery(r.weekday)), sport: sportName(r.sport), name: SPLIT_NAME[day.tag] })}
    </Text>
  ));
}

function SourceRow({ on, title, sub, onPress, divider }: { on: boolean; title: string; sub: string; onPress: () => void; divider?: boolean }) {
  const { colors } = useTheme();
  return (
    <Pressable
      accessibilityRole="radio"
      accessibilityState={{ checked: on }}
      accessibilityLabel={`${title}, ${sub}`}
      onPress={onPress}
      style={({ pressed }) => [
        styles.option,
        divider ? { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.separator } : null,
        { backgroundColor: on ? colors.tintSoft : 'transparent', opacity: pressed ? 0.7 : 1 },
      ]}>
      <View style={[styles.radio, { borderColor: on ? colors.tint : colors.tertiaryLabel }]}>
        {on ? <View style={[styles.dot, { backgroundColor: colors.tint }]} /> : null}
      </View>
      <View style={styles.optionText}>
        <Text variant="body" weight="600">
          {title}
        </Text>
        <Text variant="footnote" color="secondary">
          {sub}
        </Text>
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  block: { gap: spacing.sm },
  pad: { paddingHorizontal: spacing.xs },
  card: { gap: spacing.sm + 2 },
  chips: { flexDirection: 'row', gap: 5 },
  // Seven chips on one line at 375 px.
  dayChip: { flex: 1, paddingHorizontal: 0, justifyContent: 'center', minHeight: 44 },
  start: { alignSelf: 'flex-start' },
  options: { overflow: 'hidden' },
  option: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, paddingHorizontal: spacing.lg, paddingVertical: spacing.md, minHeight: 68 },
  optionText: { flex: 1, minWidth: 0, gap: 2 },
  radio: { width: 22, height: 22, borderRadius: 11, borderWidth: 2, alignItems: 'center', justifyContent: 'center' },
  dot: { width: 10, height: 10, borderRadius: 5 },
});
