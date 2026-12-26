/**
 * One weekday of the plan (WRK-40, step 2): which session (own program) or train / rest, and a start
 * time of its own. Changes show on the week right away.
 */
import { time, workout } from '@aurafit/core';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { ThemedSwitch } from '@/features/appearance/components';
import { BottomSheet, Button, GlassButton, GroupedList, ListRow, SymbolIcon, Text, TimeWheel, haptics, spacing } from '@/ui';

import { useDayLabels } from '../../calendar/useDayLabels';
import { SPLIT_NAME } from '../../split';
import type { SetupPlan, SetupSession } from '../model';
import { useSetupStore } from '../store';

export function DaySheet({
  day,
  plan,
  sessions,
  onClose,
}: {
  /** Weekday 1 … 7; null = closed. */
  day: number | null;
  plan: SetupPlan;
  sessions: readonly SetupSession[];
  onClose: () => void;
}) {
  const { t } = useDayLabels();
  // Keep the last day rendered while the sheet slides out.
  const [shown, setShown] = useState(day);
  if (day !== null && day !== shown) setShown(day);
  return (
    <BottomSheet
      visible={day !== null}
      onClose={onClose}
      title={shown ? t(`calendar.weekdayLong.${shown as 1}`) : ''}
      maxHeight={0.92}
      headerRight={<GlassButton symbol="xmark" size={36} accessibilityLabel={t('state.close')} onPress={onClose} />}>
      {shown ? <Body day={shown} plan={plan} sessions={sessions} onClose={onClose} /> : null}
    </BottomSheet>
  );
}

function Body({ day, plan, sessions, onClose }: { day: number; plan: SetupPlan; sessions: readonly SetupSession[]; onClose: () => void }) {
  const { t } = useDayLabels();
  const { setWeek, setWeekdays, setDayStart, dropDayStart } = useSetupStore.getState();
  const current = plan.days.find((d) => d.dayOfWeek === day) ?? null;
  // The last training day cannot become a rest day: a program needs one session.
  const onlyDay = current !== null && plan.days.length === 1;
  const check = <SymbolIcon name="checkmark" size={16} color="tint" weight="semibold" />;

  const assigned = () => Object.fromEntries(plan.days.flatMap((d) => (d.split ? [[d.dayOfWeek, d.split] as const] : [])));
  const pick = (split: workout.PersonalSplit | null) => {
    haptics.selection();
    const week = assigned();
    if (split) week[day] = split;
    else delete week[day];
    setWeek(week);
  };
  const toggleTraining = (on: boolean) => {
    haptics.selection();
    setWeekdays(on ? [...plan.weekdays, day] : plan.weekdays.filter((d) => d !== day));
  };

  return (
    <View style={styles.body}>
      {plan.source === 'own' ? (
        <GroupedList header={t('setup.day.session')}>
          {sessions.map((s) => (
            <ListRow
              key={s.split}
              title={SPLIT_NAME[s.split]}
              subtitle={
                s.exercises.length > 0
                  ? t('setup.sessions.meta', { count: s.exercises.length, minutes: workout.estimateSessionMinutes(s.exercises) })
                  : t('setup.sessions.empty')
              }
              trailing={current?.split === s.split ? check : undefined}
              chevron={false}
              onPress={() => pick(s.split)}
            />
          ))}
          <ListRow
            title={t('calendar.tag.rest')}
            subtitle={onlyDay ? t('setup.day.lastDay') : t('schedule.edit.sub.rest')}
            trailing={current === null ? check : undefined}
            chevron={false}
            disabled={onlyDay}
            onPress={() => pick(null)}
          />
        </GroupedList>
      ) : (
        <>
          <View style={styles.switchRow}>
            <View style={styles.flex}>
              <Text variant="body">{t('setup.day.train')}</Text>
              <Text variant="footnote" color="secondary">
                {current ? t('setup.day.suggested', { name: SPLIT_NAME[current.tag] }) : t('calendar.tag.rest')}
              </Text>
            </View>
            <ThemedSwitch
              value={plan.weekdays.includes(day)}
              disabled={plan.weekdays.includes(day) && plan.weekdays.length === 1}
              onValueChange={toggleTraining}
              accessibilityLabel={t('setup.day.train')}
            />
          </View>
          <Text variant="footnote" color="secondary">
            {t('setup.day.suggestedNote')}
          </Text>
        </>
      )}

      {current ? (
        <>
          <View style={styles.switchRow}>
            <View style={styles.flex}>
              <Text variant="body">{t('setup.day.ownTime')}</Text>
              <Text variant="footnote" color="secondary" style={styles.num}>
                {current.ownStart
                  ? t('setup.time.range', {
                      from: time.formatTimeOfDay(current.startMin),
                      to: time.formatTimeOfDay(current.startMin + current.minutes),
                    })
                  : t('setup.day.commonTime', { time: time.formatTimeOfDay(plan.startMin) })}
              </Text>
            </View>
            <ThemedSwitch
              value={current.ownStart}
              onValueChange={(on) => (on ? setDayStart(day, plan.startMin) : dropDayStart(day, plan))}
              accessibilityLabel={t('setup.day.ownTime')}
            />
          </View>
          {current.ownStart ? (
            <TimeWheel
              value={current.startMin}
              onChange={(v) => setDayStart(day, v)}
              step={5}
              accessibilityLabel={t('scheduleTime.sheet.wheel', { time: time.formatTimeOfDay(current.startMin) })}
            />
          ) : null}
        </>
      ) : null}
      <Button title={t('schedule.done')} onPress={onClose} />
    </View>
  );
}

const styles = StyleSheet.create({
  body: { gap: spacing.md, paddingBottom: spacing.lg },
  switchRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, minHeight: 52, paddingHorizontal: spacing.xs },
  flex: { flex: 1, minWidth: 0 },
  num: { fontVariant: ['tabular-nums'] },
});
