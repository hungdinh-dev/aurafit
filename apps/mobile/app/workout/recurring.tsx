import { time, workout } from '@aurafit/core';
import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { AccessibilityInfo, StyleSheet, View } from 'react-native';

import { todayLocal, useCanSync } from '@/features/workout/api';
import { useSaveRecurring, useStopRecurring } from '@/features/workout/calendar/api';
import { RadioOption } from '@/features/workout/calendar/components/ChoiceParts';
import { planMuscles } from '@/features/workout/calendar/model';
import { useDayLabels } from '@/features/workout/calendar/useDayLabels';
import { useTrainingCalendar } from '@/features/workout/calendar/useTrainingCalendar';
import { PushedHeader } from '@/features/workout/components/common';
import { Button, Chip, GroupedList, ListRow, Screen, SegmentedControl, Stepper, Text, dialog, haptics, spacing } from '@/ui';

const WEEKDAYS = [1, 2, 3, 4, 5, 6, 7] as const;
const HANDLINGS: readonly workout.SessionHandling[] = ['replace', 'shift', 'lighter', 'keep'];

/**
 * Thể thao cố định (WRK-24, from screen 68): a weekly sport ("đá bóng thứ 5") and how a session
 * planned on that weekday is handled every week. The suggestion uses the session the program has
 * on that weekday in the coming weeks.
 */
export default function RecurringActivityScreen() {
  const { id } = useLocalSearchParams<{ id?: string }>();
  const today = todayLocal();
  const labels = useDayLabels();
  const { t, f, sportName, weekdayEvery } = labels;
  const canSync = useCanSync();
  const calendar = useTrainingCalendar(today, time.addDays(today, 27), today);
  const existing = id ? (calendar.recurring.find((r) => r.id === id) ?? null) : null;
  const saveRule = useSaveRecurring();
  const stop = useStopRecurring();

  const [edits, setEdits] = useState<Partial<Omit<workout.RecurringActivity, 'id'>>>({});
  const rule = {
    weekday: edits.weekday ?? existing?.weekday ?? 4,
    sport: edits.sport ?? existing?.sport ?? 'football',
    minutes: edits.minutes ?? existing?.minutes ?? 90,
    intensity: edits.intensity ?? existing?.intensity ?? 'moderate',
  };
  const set = (patch: Partial<Omit<workout.RecurringActivity, 'id'>>) => setEdits((e) => ({ ...e, ...patch }));

  // The session usually planned on that weekday (without the weekly rule itself).
  const plain = calendar.resolveWith(calendar.overrides, calendar.recurring.filter((r) => r.id !== id));
  const onWeekday = plain.find((d) => time.isoWeekday(d.date) === rule.weekday && d.session);
  const session = onWeekday?.session ? (calendar.sessionById.get(onWeekday.session.id) ?? null) : null;
  const suggestion = workout.suggestHandling({ ...rule, sessionMuscles: planMuscles(session) });
  const action = edits.action ?? existing?.action ?? suggestion.recommended;
  const [error, setError] = useState<string | null>(null);

  const done = (message: string) => {
    haptics.success();
    AccessibilityInfo.announceForAccessibility(message);
    if (router.canGoBack()) router.back();
  };
  const onSave = () => {
    setError(null);
    if (!canSync) {
      setError(t('dayPlan.notSignedIn'));
      return;
    }
    saveRule.mutate(
      { id: existing?.id ?? null, ...rule, action, startsOn: today },
      { onSuccess: () => done(t('recurring.saved')), onError: () => setError(t('dayPlan.saveError')) }
    );
  };
  const onStop = async () => {
    if (!existing) return;
    const ok = await dialog.confirm({
      title: t('recurring.stopTitle', { sport: sportName(existing.sport) }),
      message: t('recurring.stopMessage'),
      confirmLabel: t('recurring.stop'),
      cancelLabel: t('recurring.cancel'),
      destructive: true,
    });
    if (!ok) return;
    stop.mutate(
      { id: existing.id, startsOn: existing.startsOn, today },
      { onSuccess: () => done(t('recurring.stopped')), onError: () => setError(t('dayPlan.saveError')) }
    );
  };

  const handlingText = (h: workout.SessionHandling) => {
    const name = session?.name ?? '';
    const sport = sportName(rule.sport);
    switch (h) {
      case 'replace':
        return {
          title: t('dayPlan.option.replaceSport', { sport }),
          description: session ? t('recurring.replaceDesc', { name }) : t('recurring.replaceDescAny'),
        };
      case 'shift':
        return {
          title: t('dayPlan.option.shift'),
          description: session ? t('recurring.shiftDesc', { name }) : t('recurring.shiftDescAny'),
        };
      case 'lighter':
        return { title: t('dayPlan.option.lighter'), description: t('dayPlan.option.lighterSportDesc') };
      case 'keep':
        return { title: t('dayPlan.option.keep'), description: t('dayPlan.option.keepDesc', { sport }) };
    }
  };

  return (
    <>
      <PushedHeader />
      <Screen title={existing ? t('recurring.titleEdit') : t('recurring.titleAdd')}>
        <View style={styles.section}>
          <Text variant="footnote" color="secondary" style={styles.caption} accessibilityRole="header">
            {t('recurring.weekday')}
          </Text>
          <View style={styles.chips}>
            {WEEKDAYS.map((w) => (
              <Chip
                key={w}
                label={t(`weekdayShort.${w}` as 'weekdayShort.1')}
                selected={rule.weekday === w}
                onPress={() => set({ weekday: w })}
                style={styles.dayChip}
              />
            ))}
          </View>
        </View>

        <View style={styles.section}>
          <Text variant="footnote" color="secondary" style={styles.caption} accessibilityRole="header">
            {t('dayChange.sportLabel')}
          </Text>
          <View style={styles.chips}>
            {workout.SPORT_CODES.map((s) => (
              <Chip key={s} label={sportName(s)} selected={rule.sport === s} onPress={() => set({ sport: s })} />
            ))}
          </View>
        </View>

        <GroupedList footer={t(`dayChange.intensityNote.${rule.intensity}`)}>
          <ListRow
            title={t('dayChange.duration')}
            trailing={
              <Stepper
                value={rule.minutes}
                onChange={(v) => set({ minutes: v })}
                min={15}
                max={240}
                step={15}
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
                value={rule.intensity}
                onChange={(v) => set({ intensity: v })}
                segmentWidth={72}
              />
            }
          />
        </GroupedList>

        <View style={styles.section}>
          <Text variant="footnote" color="secondary" style={styles.caption} accessibilityRole="header">
            {session
              ? t('recurring.handling', { weekday: weekdayEvery(rule.weekday), name: session.name })
              : t('recurring.handlingNone', { weekday: weekdayEvery(rule.weekday) })}
          </Text>
          <View style={styles.options} accessibilityRole="radiogroup">
            {HANDLINGS.map((h) => {
              const text = handlingText(h);
              return (
                <RadioOption
                  key={h}
                  title={text.title}
                  description={text.description}
                  checked={action === h}
                  badge={h === suggestion.recommended ? t('dayPlan.recommended') : null}
                  onPress={() => set({ action: h })}
                />
              );
            })}
          </View>
        </View>

        {error ? (
          <Text variant="footnote" color="destructive" accessibilityRole="alert" accessibilityLiveRegion="assertive">
            {error}
          </Text>
        ) : null}
        <Button title={t('recurring.save')} loading={saveRule.isPending} onPress={onSave} />
        {existing ? (
          <Button title={t('recurring.stop')} variant="plain" destructive loading={stop.isPending} onPress={() => void onStop()} />
        ) : null}
      </Screen>
    </>
  );
}

const styles = StyleSheet.create({
  section: { gap: spacing.sm },
  caption: { paddingHorizontal: spacing.lg },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  dayChip: { minWidth: 44, justifyContent: 'center' },
  options: { gap: 10 },
});
