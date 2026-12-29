/**
 * Giờ bắt đầu (WRK-34, screen L1f2): the start time of a planned session, from the session editor
 * header (L2b). Hour : minute wheel in 5-minute steps, common times, the end time from
 * `workout.estimateSessionMinutes` (AuraFit's own rule), "Áp dụng cho" every session of the slot or
 * only this date, and a reminder 30 minutes before. "Tiếp: xem bài tập" saves and opens the editor.
 */
import { time, workout } from '@aurafit/core';
import { router, type Href } from 'expo-router';
import { useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';

import { ThemedSwitch } from '@/features/appearance/components';
import { BottomSheet, Button, Chip, GlassButton, SegmentedControl, SymbolIcon, Text, TimeWheel, haptics, radii, spacing, useTheme } from '@/ui';

import { todayLocal, useActiveProgram, useCanSync, useSaveSessionTime, type ActiveProgram, type PlanSession } from '../../api';
import { sessionDate, slotOfSession, timeTargets, type TimeScope } from '../../schedule';
import { SPLIT_NAME, displaySessionName, splitTag } from '../../split';
import { clockToMin, minToClock } from '../timeGrid';
import { useDayLabels } from '../useDayLabels';

/** Common start times (board L1f2): 06:00, 17:00, 17:30, 18:00, 18:30, 19:00. */
export const COMMON_TIMES = [360, 1020, 1050, 1080, 1110, 1140] as const;
const DEFAULT_START = 18 * 60;
export const REMIND_BEFORE_MIN = 30;
const MAX_MUSCLES = 3;

export interface SessionTimeTarget {
  sessionId: string;
  /** Date the session is timed for; null when it has none (rotation). */
  date: string | null;
}

export function SessionTimeSheet({
  target,
  onClose,
  showNext = true,
}: {
  /** Session being timed; null = closed. */
  target: SessionTimeTarget | null;
  onClose: () => void;
  /** "Tiếp: xem bài tập" (hidden when opened from the editor itself). */
  showNext?: boolean;
}) {
  const { t } = useDayLabels();
  const program = useActiveProgram();
  // Keep the last session rendered while the sheet slides out.
  const [shown, setShown] = useState(target);
  if (target && target !== shown) setShown(target);
  const p = program.data ?? null;
  const session = p && shown ? (p.sessions.find((s) => s.id === shown.sessionId) ?? null) : null;
  const name = session && p ? sessionTitle(t, p, session) : '';
  return (
    <BottomSheet
      visible={target !== null}
      onClose={onClose}
      title={name || t('scheduleTime.sheet.start')}
      maxHeight={0.92}
      headerRight={<GlassButton symbol="xmark" size={36} accessibilityLabel={t('scheduleTime.sheet.close')} onPress={onClose} />}>
      {p && session && shown ? (
        <SheetBody
          key={`${shown.sessionId}|${shown.date ?? ''}`}
          program={p}
          session={session}
          date={shown.date ?? sessionDate(p, session)}
          name={name}
          showNext={showNext}
          onDone={onClose}
        />
      ) : null}
    </BottomSheet>
  );
}

function sessionTitle(t: ReturnType<typeof useDayLabels>['t'], p: ActiveProgram, s: PlanSession) {
  const tag = splitTag(s, p.split);
  return tag ? SPLIT_NAME[tag] : displaySessionName(s.name);
}

function SheetBody({
  program,
  session,
  date,
  name,
  showNext,
  onDone,
}: {
  program: ActiveProgram;
  session: PlanSession;
  date: string | null;
  name: string;
  showNext: boolean;
  onDone: () => void;
}) {
  const { t, f, names, dayLabel, weekdayLong } = useDayLabels();
  const { colors } = useTheme();
  const canSync = useCanSync();
  const save = useSaveSessionTime();
  const today = todayLocal();
  const [start, setStart] = useState(() => clockToMin(session.startTime) ?? DEFAULT_START);
  const [remind, setRemind] = useState(() => (session.startTime ? session.remindBeforeMin !== null : true));
  const [scope, setScope] = useState<TimeScope>('all');
  const [pending, setPending] = useState<'next' | 'save' | null>(null);

  const minutes = workout.estimateSessionMinutes(session.exercises);
  const sets = session.exercises.reduce((a, e) => a + e.sets, 0);
  const muscles = [...new Set(session.exercises.flatMap((e) => workout.getExercise(e.exerciseSlug)?.primaryMuscle ?? []))]
    .slice(0, MAX_MUSCLES)
    .map((m) => names.muscle(m))
    .join(' · ');
  const slot = slotOfSession(program, session.id, today);
  const allLabel = slot?.dayOfWeek
    ? t('scheduleTime.sheet.applyAll', { weekday: weekdayLong(`2024-01-0${slot.dayOfWeek}`) })
    : t('scheduleTime.sheet.applyAllRotation', { name });
  const onceLabel = date ? t('scheduleTime.sheet.applyOnce', { date: f.dayMonth(date) }) : t('schedule.saveSheet.once');
  const sub = [date ? dayLabel(date) : null, muscles].filter(Boolean).join(' · ');

  const submit = async (kind: 'next' | 'save') => {
    setPending(kind);
    try {
      await save.mutateAsync({
        sessionIds: timeTargets(program, session.id, today, scope),
        startTime: minToClock(start),
        remindBeforeMin: remind ? REMIND_BEFORE_MIN : null,
      });
      haptics.success();
      onDone();
      if (kind === 'next') router.push(`/workout/schedule-day?session=${session.id}` as Href);
    } catch {
      haptics.error();
    } finally {
      setPending(null);
    }
  };

  return (
    <View style={styles.body}>
      {sub ? (
        <Text variant="footnote" color="secondary">
          {sub}
        </Text>
      ) : null}

      <Text variant="footnote" color="secondary" style={styles.label}>
        {t('scheduleTime.sheet.start')}
      </Text>
      <TimeWheel
        value={start}
        onChange={setStart}
        step={5}
        accessibilityLabel={t('scheduleTime.sheet.wheel', { time: time.formatTimeOfDay(start) })}
      />
      <Text variant="caption" color="tertiary" align="center">
        {t('scheduleTime.sheet.wheelHint')}
      </Text>

      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        accessibilityLabel={t('scheduleTime.sheet.chips')}
        contentContainerStyle={styles.chips}>
        {COMMON_TIMES.map((m) => (
          <Chip key={m} label={time.formatTimeOfDay(m)} selected={m === start} onPress={() => setStart(m)} />
        ))}
      </ScrollView>

      <View style={styles.endRow}>
        <SymbolIcon name="clock" size={16} color="secondary" />
        <Text variant="subheadline" style={[styles.flex, styles.num]}>
          {t('scheduleTime.sheet.ends', { time: time.formatTimeOfDay(start + minutes), minutes })}
        </Text>
      </View>
      <Text variant="footnote" color="tertiary" style={styles.endNote}>
        {t('scheduleTime.sheet.endsNote', { count: session.exercises.length, sets })}
      </Text>

      <Text variant="footnote" color="secondary" style={styles.label}>
        {t('scheduleTime.sheet.applyTo')}
      </Text>
      <SegmentedControl
        accessibilityLabel={t('scheduleTime.sheet.applyTo')}
        options={[
          { value: 'all', label: allLabel },
          { value: 'once', label: onceLabel },
        ]}
        value={scope}
        onChange={setScope}
      />

      <View style={[styles.remind, { backgroundColor: colors.surfaceNested }]}>
        <View style={styles.flex}>
          <Text variant="body">{t('scheduleTime.sheet.remind', { minutes: REMIND_BEFORE_MIN })}</Text>
          {remind ? (
            <Text variant="footnote" color="secondary" style={styles.num}>
              {t('scheduleTime.sheet.remindAt', { time: time.formatTimeOfDay(start - REMIND_BEFORE_MIN) })}
            </Text>
          ) : null}
        </View>
        <ThemedSwitch
          value={remind}
          onValueChange={setRemind}
          accessibilityLabel={t('scheduleTime.sheet.remind', { minutes: REMIND_BEFORE_MIN })}
        />
      </View>

      {save.isError ? (
        <Text variant="footnote" color="destructive">
          {t('scheduleTime.sheet.error')}
        </Text>
      ) : null}
      {showNext ? (
        <>
          <Button
            title={t('scheduleTime.sheet.next')}
            symbol="chevron.right"
            loading={pending === 'next'}
            disabled={!canSync || pending !== null}
            onPress={() => void submit('next')}
          />
          <Button
            title={t('scheduleTime.sheet.saveOnly')}
            variant="gray"
            loading={pending === 'save'}
            disabled={!canSync || pending !== null}
            onPress={() => void submit('save')}
          />
        </>
      ) : (
        <Button
          title={t('scheduleTime.sheet.save')}
          loading={pending === 'save'}
          disabled={!canSync || pending !== null}
          onPress={() => void submit('save')}
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  body: { gap: spacing.sm },
  flex: { flex: 1 },
  num: { fontVariant: ['tabular-nums'] },
  label: { marginTop: spacing.sm, paddingHorizontal: spacing.xs },
  chips: { gap: spacing.xs, paddingVertical: spacing.xs },
  endRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, paddingHorizontal: spacing.xs },
  endNote: { paddingLeft: spacing.xs + 16 + spacing.sm },
  remind: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    minHeight: 60,
    borderRadius: radii.inner,
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.sm,
    marginTop: spacing.sm,
  },
});
