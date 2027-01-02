/**
 * Tập bù (WRK-47): a sheet from a missed day of the Train tab's week. Pick today or a later day of the
 * week for the missed session; the session already there goes to the next free day, or is skipped
 * when the week has none (said on each choice). The week is shown before saving. Saved as one batch,
 * so "Hoàn tác" on the missed day brings everything back. Logic in `../placeSession.ts`.
 */
import { time, type workout } from '@aurafit/core';
import { useState } from 'react';
import { AccessibilityInfo, StyleSheet, View } from 'react-native';

import { BottomSheet, Button, GlassButton, Text, dialog, haptics, spacing } from '@/ui';

import { displaySessionName } from '../../split';
import { useSaveDayChange } from '../api';
import { previewOverrides } from '../model';
import { makeUpDays, placeSession, settleDrafts } from '../placeSession';
import { changedDates } from '../swapToday';
import { useDayLabels } from '../useDayLabels';
import type { TrainingCalendar } from '../useTrainingCalendar';
import { RadioOption } from './ChoiceParts';
import { WeekPreview } from './WeekPreview';

export function MakeUpSheet({
  date,
  calendar,
  today,
  onClose,
}: {
  /** The missed day; null = closed. */
  date: string | null;
  calendar: TrainingCalendar;
  today: string;
  onClose: () => void;
}) {
  const { t } = useDayLabels();
  // A fresh body each time the sheet opens; the last one stays while it slides out.
  const [shown, setShown] = useState<{ date: string; opened: number } | null>(null);
  const [wasDate, setWasDate] = useState<string | null>(null);
  if (date !== wasDate) {
    setWasDate(date);
    if (date) setShown({ date, opened: (shown?.opened ?? 0) + 1 });
  }
  return (
    <BottomSheet
      visible={date !== null}
      onClose={onClose}
      title={t('makeUp.title')}
      maxHeight={0.92}
      headerRight={<GlassButton symbol="xmark" size={36} accessibilityLabel={t('state.close')} onPress={onClose} />}>
      {shown ? <MakeUpBody key={shown.opened} missedDate={shown.date} current={calendar} today={today} onDone={onClose} /> : null}
    </BottomSheet>
  );
}

function MakeUpBody({
  missedDate,
  current,
  today,
  onDone,
}: {
  missedDate: string;
  current: TrainingCalendar;
  today: string;
  onDone: () => void;
}) {
  const { t, dayLabel } = useDayLabels();
  const save = useSaveDayChange();
  // The week as it was when the sheet opened: once saved, the day is not missed any more.
  const [calendar] = useState(current);
  const weekDates = time.weekDates(missedDate);
  const inWeek = (days: readonly workout.CalendarDay[]) =>
    weekDates.map((d) => days.find((x) => x.date === d)).filter((d): d is workout.CalendarDay => !!d);
  const week = inWeek(calendar.days);
  const session = week.find((d) => d.date === missedDate)?.session ?? null;
  const choices = session
    ? makeUpDays(week, missedDate, today).map((day) => ({ day, placed: placeSession({ week, date: day.date, session, displaced: 'later' }) }))
    : [];
  const [picked, setPicked] = useState<string | null>(null);
  const choice = choices.find((c) => c.day.date === picked) ?? choices[0] ?? null;
  const resolve = (drafts: Parameters<typeof previewOverrides>[1]) =>
    calendar.resolveWith(previewOverrides(calendar.overrides, drafts));
  const drafts = choice ? settleDrafts({ week, want: choice.placed.want, drafts: choice.placed.drafts, resolve }) : [];
  const preview = choice ? inWeek(resolve(drafts)) : week;
  const name = session ? displaySessionName(session.name) : '';

  const sub = ({ day, placed }: (typeof choices)[number]): string => {
    if (!day.session) return t('makeUp.restDay');
    if (!placed.displaced) return t('makeUp.already', { session: name });
    const other = displaySessionName(placed.displaced.session.name);
    return placed.displaced.to
      ? t('makeUp.displaced', { session: other, day: dayLabel(placed.displaced.to) })
      : t('makeUp.dropped', { session: other });
  };

  const onSave = () => {
    if (drafts.length === 0) return;
    const sessionOn = (d: string) => calendar.byDate.get(d)?.session?.id ?? null;
    save.mutate(
      {
        drafts,
        programId: calendar.program?.id ?? null,
        plannedSessionIds: Object.fromEntries(drafts.map((d) => [d.localDate, sessionOn(d.localDate)])),
        clearDates: [...new Set(drafts.map((d) => d.localDate))],
      },
      {
        onSuccess: () => {
          haptics.success();
          AccessibilityInfo.announceForAccessibility(t('makeUp.saved'));
          onDone();
        },
        onError: () => {
          haptics.error();
          void dialog.notify({ title: t('swapToday.error') });
        },
      }
    );
  };

  return (
    <View style={styles.body}>
      <Text variant="footnote" color="secondary" style={styles.note}>
        {t('makeUp.intro', { session: name, day: dayLabel(missedDate) })}
      </Text>
      <View style={styles.options} accessibilityRole="radiogroup" accessibilityLabel={t('makeUp.title')}>
        {choices.map((c) => (
          <RadioOption
            key={c.day.date}
            title={dayLabel(c.day.date)}
            badge={c.day.date === today ? t('calendar.badge.today') : null}
            description={sub(c)}
            descriptionColor={c.placed.displaced && !c.placed.displaced.to ? 'warning' : undefined}
            checked={c === choice}
            onPress={() => {
              haptics.selection();
              setPicked(c.day.date);
            }}
          />
        ))}
      </View>
      <WeekPreview days={preview} changed={changedDates(week, preview)} tags={calendar.tagBySession} />
      <Text variant="footnote" color="secondary" style={styles.note}>
        {t('swapToday.note')}
      </Text>
      <Button
        title={choice ? t('makeUp.cta', { session: name, day: dayLabel(choice.day.date) }) : t('makeUp.title')}
        loading={save.isPending}
        disabled={!choice || save.isPending}
        onPress={onSave}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  body: { gap: spacing.md, paddingTop: spacing.xs, paddingBottom: spacing.lg },
  options: { gap: 10 },
  note: { paddingHorizontal: spacing.xs },
});
