import { time, workout } from '@aurafit/core';
import { router, useLocalSearchParams, type Href } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { ThemedSwitch } from '@/features/appearance/components';
import { todayLocal } from '@/features/workout/api';
import { RadioOption, ReasonTile } from '@/features/workout/calendar/components/ChoiceParts';
import {
  DAY_REASONS,
  draftFromParams,
  draftToParams,
  sessionTotals,
  type DayChangeDraft,
} from '@/features/workout/calendar/model';
import { useDayLabels } from '@/features/workout/calendar/useDayLabels';
import { useTrainingCalendar } from '@/features/workout/calendar/useTrainingCalendar';
import { PushedHeader } from '@/features/workout/components/common';
import { Button, Card, Chip, GroupedList, ListRow, Screen, SegmentedControl, Stepper, Text, spacing } from '@/ui';

const MINUTES_STEP = 15;

/**
 * Đổi lịch một ngày (WRK-24, screen 69): why the day changes – a sport, busy / away, tired or ill,
 * or another session – and the details of each. "Xem đề xuất" opens screen 70 with the choice.
 */
export default function DayChangeScreen() {
  const params = useLocalSearchParams();
  const today = todayLocal();
  const [draft, setDraft] = useState<DayChangeDraft>(() => draftFromParams(params, today));
  const set = (patch: Partial<DayChangeDraft>) => setDraft((d) => ({ ...d, ...patch }));
  const labels = useDayLabels();
  const { t, f, sportName, dayLabel, weekdayEvery } = labels;

  const calendar = useTrainingCalendar(time.addDays(draft.date, -1), time.addDays(draft.date, 14), today);
  const day = calendar.byDate.get(draft.date) ?? null;
  const session = day?.session ? (calendar.sessionById.get(day.session.id) ?? null) : null;
  const totals = session ? sessionTotals(session) : null;
  const yesterday = calendar.byDate.get(time.addDays(draft.date, -1)) ?? null;
  const rotation = calendar.program?.scheduleMode === 'rotation';

  // Busy: training sessions in the busy range.
  const busyEnd = time.addDays(draft.date, draft.busyDays - 1);
  const busySessions = workout.sessionDatesIn(calendar.days, draft.date, draft.busyDays).length;

  // Swap: the next sessions that differ from today's (weekday mode), then mobility and rest.
  const swapDays = rotation ? [] : workout.nextOtherSessionDates(calendar.days, draft.date);
  const swapChoices = [
    ...swapDays.map((d) => {
      const s = d.session!;
      const sameAsYesterday = !!yesterday?.session && yesterday.session.focus === s.focus && yesterday.status !== 'missed';
      return {
        value: d.date,
        title: s.name,
        description: sameAsYesterday
          ? t('dayChange.swap.recent', { name: yesterday!.session!.name })
          : t('dayChange.swap.from', { day: dayLabel(d.date) }),
        warn: sameAsYesterday,
      };
    }),
    { value: 'mobility', title: t('calendar.sport.mobility'), description: t('dayChange.swap.mobilityNote'), warn: false },
    {
      value: 'rest',
      title: t('calendar.tag.rest'),
      description: session ? t('dayChange.swap.restNote', { name: session.name }) : t('dayChange.swap.restNoteNone'),
      warn: false,
    },
  ];
  const swapValue = swapChoices.some((c) => c.value === draft.swap) ? draft.swap : (swapChoices[0]?.value ?? 'rest');

  const reasonLabel = (r: (typeof DAY_REASONS)[number]) => t(`dayChange.reason.${r}`);
  const next = () =>
    router.push(
      `/workout/day-plan?${new URLSearchParams(draftToParams({ ...draft, swap: swapValue })).toString()}` as Href
    );

  return (
    <>
      <PushedHeader />
      <Screen title={t('dayChange.title', { day: dayLabel(draft.date) })}>
        <Card level="nested">
          <Text variant="body">
            {session ? t('dayChange.current', { name: session.name }) : t('dayChange.currentRest')}
          </Text>
          {totals ? (
            <Text variant="footnote" color="secondary">
              {t('calendar.sub.planned', { exercises: totals.exercises, sets: totals.sets, minutes: totals.minutes })}
            </Text>
          ) : null}
          {day?.override ? (
            <Text variant="footnote" color="warning">
              {t('dayChange.hasOverride')}
            </Text>
          ) : null}
        </Card>

        <View style={styles.section}>
          <Text variant="footnote" color="secondary" style={styles.caption} accessibilityRole="header">
            {t('dayChange.reasonsLabel')}
          </Text>
          <View style={styles.tiles}>
            {DAY_REASONS.map((r) => (
              <ReasonTile key={r} label={reasonLabel(r)} selected={draft.reason === r} onPress={() => set({ reason: r })} />
            ))}
          </View>
        </View>

        {draft.reason === 'sport' ? (
          <>
            <View style={styles.section}>
              <Text variant="footnote" color="secondary" style={styles.caption} accessibilityRole="header">
                {t('dayChange.sportLabel')}
              </Text>
              <View style={styles.chips}>
                {workout.SPORT_CODES.map((s) => (
                  <Chip key={s} label={sportName(s)} selected={draft.sport === s} onPress={() => set({ sport: s })} />
                ))}
              </View>
            </View>
            <GroupedList footer={t(`dayChange.intensityNote.${draft.intensity}`)}>
              <ListRow
                title={t('dayChange.duration')}
                trailing={
                  <Stepper
                    value={draft.minutes}
                    onChange={(v) => set({ minutes: v })}
                    min={15}
                    max={240}
                    step={MINUTES_STEP}
                    format={(v) => t('dayChange.minutes', { value: f.num(v) })}
                    accessibilityLabel={t('dayChange.duration')}
                    decrementLabel={t('dayChange.less')}
                    incrementLabel={t('dayChange.more')}
                  />
                }
              />
              <ListRow
                title={t('dayChange.intensity')}
                trailing={
                  <SegmentedControl
                    accessibilityLabel={t('dayChange.intensity')}
                    options={workout.SPORT_INTENSITIES.map((i) => ({ value: i, label: t(`calendar.intensityLabel.${i}`) }))}
                    value={draft.intensity}
                    onChange={(v) => set({ intensity: v })}
                    segmentWidth={72}
                  />
                }
              />
              <ListRow
                title={t('dayChange.repeat', { weekday: weekdayEvery(time.isoWeekday(draft.date)) })}
                subtitle={t('dayChange.repeatHint')}
                trailing={
                  <ThemedSwitch
                    value={draft.repeat}
                    onValueChange={(v) => set({ repeat: v })}
                    accessibilityLabel={t('dayChange.repeat', { weekday: weekdayEvery(time.isoWeekday(draft.date)) })}
                  />
                }
              />
            </GroupedList>
          </>
        ) : null}

        {draft.reason === 'busy' ? (
          <GroupedList
            footer={`${
              draft.busyDays === 1
                ? t('dayChange.busy.one', { from: dayLabel(draft.date) })
                : t('dayChange.busy.range', { from: dayLabel(draft.date), to: dayLabel(busyEnd) })
            } ${busySessions > 0 ? t('dayChange.busy.sessions', { count: busySessions }) : t('dayChange.busy.none')}`}>
            <ListRow
              title={t('dayChange.busy.days')}
              trailing={
                <Stepper
                  value={draft.busyDays}
                  onChange={(v) => set({ busyDays: v })}
                  min={1}
                  max={7}
                  format={(v) => t('dayChange.busy.value', { count: v })}
                  accessibilityLabel={t('dayChange.busy.days')}
                  decrementLabel={t('dayChange.less')}
                  incrementLabel={t('dayChange.more')}
                />
              }
            />
          </GroupedList>
        ) : null}

        {draft.reason === 'sick' ? (
          <View style={styles.options} accessibilityRole="radiogroup">
            {(['tired', 'ill'] as const).map((k) => (
              <RadioOption
                key={k}
                title={t(`dayChange.sick.${k}`)}
                description={t(`dayChange.sick.${k}Note`)}
                checked={draft.sick === k}
                onPress={() => set({ sick: k })}
              />
            ))}
          </View>
        ) : null}

        {draft.reason === 'swap' ? (
          <View style={styles.section}>
            <Text variant="footnote" color="secondary" style={styles.caption} accessibilityRole="header">
              {t('dayChange.swap.label')}
            </Text>
            <View style={styles.options} accessibilityRole="radiogroup">
              {swapChoices.map((c) => (
                <RadioOption
                  key={c.value}
                  title={c.title}
                  description={c.description}
                  descriptionColor={c.warn ? 'warning' : undefined}
                  checked={swapValue === c.value}
                  onPress={() => set({ swap: c.value })}
                />
              ))}
            </View>
          </View>
        ) : null}

        <Button title={t('dayChange.next')} onPress={next} />
      </Screen>
    </>
  );
}

const styles = StyleSheet.create({
  section: { gap: spacing.sm },
  caption: { paddingHorizontal: spacing.lg },
  tiles: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  options: { gap: 10 },
});
