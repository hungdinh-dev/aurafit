/**
 * Đổi buổi hôm nay (WRK-36, board T1f): a sheet from the Train tab's today card. Pick what to train
 * today – another session of this week (with its day, muscles and a recovery tag), any other session
 * of the program, cardio or rest –
 * then how today's own session is handled (swap days / skip it this week, or move it to the next
 * free rest day). A 7-day preview rings the days that change. This week only; the fixed schedule
 * and later weeks stay. Saved as a day override, so today's card offers "Hoàn tác" afterwards.
 * Logic in `../../calendar/swapToday.ts`.
 */
import { time, workout } from '@aurafit/core';
import { router, type Href } from 'expo-router';
import { useState, type ReactNode } from 'react';
import { AccessibilityInfo, Pressable, StyleSheet, View } from 'react-native';

import { useRecovery } from '@/features/recovery/useRecovery';
import {
  BottomSheet,
  Button,
  GlassButton,
  MIN_TOUCH,
  Skeleton,
  SkeletonRows,
  Text,
  dialog,
  haptics,
  radii,
  spacing,
  useTheme,
} from '@/ui';

import { useSaveDayChange } from '../../calendar/api';
import { planMuscles, previewOverrides, toCalendarProgram } from '../../calendar/model';
import {
  changedDates,
  defaultTarget,
  effectiveMode,
  nextFreeDay,
  recoveryTag,
  swapDrafts,
  swapModes,
  swapTargets,
  type SwapMode,
  type SwapTarget,
} from '../../calendar/swapToday';
import { useDayLabels } from '../../calendar/useDayLabels';
import type { TrainingCalendar } from '../../calendar/useTrainingCalendar';
import { hasExerciseMedia } from '../../exerciseMedia';
import { ExerciseThumb } from '../../components/ExerciseMedia';
import { MuscleThumb } from '../../components/MuscleThumb';
import { usePlanExerciseText } from '../../components/PlanExerciseList';
import { adaptSession, programWeek } from '../../plan';
import { SPLIT_SHORT, displaySessionName } from '../../split';

/** Muscles named under a session ("Lưng · Xô · Tay trước"). */
const MAX_MUSCLES = 3;

export interface SwapTodaySheetProps {
  visible: boolean;
  onClose: () => void;
  today: string;
  /** The Train tab's calendar of this week (Monday … Sunday). */
  calendar: TrainingCalendar;
  /** Equipment of today's place: the picked session's exercises are adapted to it. */
  equipment: readonly workout.EquipmentCode[];
}

export function SwapTodaySheet({ visible, onClose, today, calendar, equipment }: SwapTodaySheetProps) {
  const { t } = useDayLabels();
  // A fresh body (picks reset) every time the sheet opens; the last one stays while it slides out.
  const [opened, setOpened] = useState(0);
  const [wasVisible, setWasVisible] = useState(visible);
  if (visible !== wasVisible) {
    setWasVisible(visible);
    if (visible) setOpened((n) => n + 1);
  }
  return (
    <BottomSheet
      visible={visible}
      onClose={onClose}
      title={t('swapToday.title')}
      maxHeight={0.92}
      headerRight={<GlassButton symbol="xmark" size={36} accessibilityLabel={t('state.close')} onPress={onClose} />}>
      {opened > 0 ? <SwapBody key={opened} today={today} calendar={calendar} equipment={equipment} onDone={onClose} /> : null}
    </BottomSheet>
  );
}

function SwapBody({
  today,
  calendar,
  equipment,
  onDone,
}: {
  today: string;
  calendar: TrainingCalendar;
  equipment: readonly workout.EquipmentCode[];
  onDone: () => void;
}) {
  const labels = useDayLabels();
  const { t, names, dayLabel, weekdayLong } = labels;
  const { colors } = useTheme();
  const recovery = useRecovery();
  const save = useSaveDayChange();
  const planText = usePlanExerciseText();

  const weekDates = time.weekDates(today);
  const week = weekDates.map((d) => calendar.byDate.get(d)).filter((d): d is workout.CalendarDay => !!d);
  const todayDay = calendar.byDate.get(today) ?? null;
  const current = todayDay?.session ?? null;
  const hasSession = !!current;
  const rotation = calendar.program?.scheduleMode === 'rotation';
  const sessionName = (s: workout.CalendarSession) => displaySessionName(s.name);
  const currentName = current ? sessionName(current) : t('calendar.tag.rest');

  const targets = swapTargets({
    today,
    week,
    rotation,
    program: calendar.program
      ? { sessions: toCalendarProgram(calendar.program).sessions, weekNo: programWeek(calendar.program.startedOn, today, calendar.program.totalWeeks) }
      : null,
  });
  const [targetKey, setTargetKey] = useState<string | null>(null);
  const target: SwapTarget | null = targets.find((x) => x.key === targetKey) ?? defaultTarget(targets, hasSession);
  const freeDay = nextFreeDay(week, today);
  const modes = target ? swapModes({ hasSession, pick: target.pick, freeDay, offWeek: target.date === null }) : [];
  const [chosenMode, setChosenMode] = useState<SwapMode | null>(null);
  const mode = effectiveMode(modes, chosenMode);
  const drafts = target ? swapDrafts({ today, hasSession, target, mode, freeDay }) : [];
  const isCardio = target?.pick === 'cardio';
  const targetName = target?.session ? sessionName(target.session) : isCardio ? t('swapToday.cardio') : t('swapToday.rest');

  // Week preview: the same resolver as the calendar, with the change applied.
  const preview = drafts.length > 0 ? calendar.resolveWith(previewOverrides(calendar.overrides, drafts)) : week;
  const previewWeek = weekDates.map((d) => preview.find((x) => x.date === d)).filter((d): d is workout.CalendarDay => !!d);
  const changed = changedDates(week, previewWeek);
  // What the user will train today, with the loads set in the schedule.
  const picked = target?.session ? preview.find((d) => d.date === today)?.session : null;
  const pickedPlan = picked ? calendar.sessionById.get(picked.id) : null;
  const exercises = pickedPlan ? adaptSession(pickedPlan.exercises, equipment).exercises : [];
  if (isCardio) changed.add(today);
  const cellLabel = (d: workout.CalendarDay): { text: string; rest: boolean } => {
    if (isCardio && d.date === today) return { text: t('swapToday.cardio'), rest: false };
    if (d.session) {
      const tag = calendar.tagBySession.get(d.session.id);
      return { text: tag ? SPLIT_SHORT[tag] : sessionName(d.session), rest: false };
    }
    if (d.activities[0]) return { text: labels.sportTag(d.activities[0].sport), rest: false };
    return { text: t('calendar.tag.rest'), rest: true };
  };

  // Recovery tag of a session target (our own estimate from the core recovery model).
  const musclesOf = (s: workout.CalendarSession) => planMuscles(calendar.sessionById.get(s.id));
  const tagFor = (s: workout.CalendarSession) => recoveryTag(musclesOf(s), recovery.muscles);
  const targetTag = target?.session ? tagFor(target.session) : null;

  const modeText = (m: SwapMode): { title: string; sub: string } => {
    switch (m) {
      case 'swap':
        return target?.date
          ? {
              title: t('swapToday.swap', { session: currentName, day: dayLabel(target.date) }),
              sub: t('swapToday.swapSub', { target: targetName, day: weekdayLong(target.date), session: currentName }),
            }
          : { title: '', sub: '' };
      case 'move':
        return freeDay
          ? {
              title: t('swapToday.move', { session: currentName, day: dayLabel(freeDay) }),
              sub: t('swapToday.moveSub', { day: weekdayLong(freeDay) }),
            }
          : { title: t('swapToday.moveNone', { session: currentName }), sub: t('swapToday.moveNoneSub') };
      case 'instead':
      case 'drop':
        return { title: t('swapToday.skip', { session: currentName }), sub: t('swapToday.skipSub') };
    }
  };

  const notes = [
    !hasSession && target?.date ? t('swapToday.noteRestDay') : null,
    // One way to handle today's own session: said here instead of a list with a single choice.
    hasSession && target?.session && !target.date ? t('swapToday.noteInstead', { target: targetName, session: currentName }) : null,
    targetTag && !targetTag.ready ? t('swapToday.noteRecovery', { muscle: names.muscle(targetTag.muscle), pct: targetTag.pct }) : null,
    mode === 'instead' && target?.date
      ? t('swapToday.noteTwice', { target: targetName, day: weekdayLong(target.date), session: currentName })
      : null,
    isCardio ? t('swapToday.noteCardio') : null,
    rotation ? t('schedule.edit.rotationNote') : null,
    t('swapToday.note'),
  ].filter((n): n is string => !!n);

  const fail = () => {
    haptics.error();
    void dialog.notify({ title: t('swapToday.error') });
  };
  const onConfirm = () => {
    if (isCardio) {
      onDone();
      router.push(`/workout/day-change?date=${today}&reason=sport` as Href);
      return;
    }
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
        // Undo: today's card shows the change with "Hoàn tác" (the calendar's undo).
        onSuccess: () => {
          haptics.success();
          AccessibilityInfo.announceForAccessibility(t('swapToday.saved'));
          onDone();
        },
        onError: fail,
      }
    );
  };

  const ctaTitle = target?.pick === 'rest' ? t('swapToday.ctaRest') : t('swapToday.cta', { target: targetName });
  const canConfirm = !!target && !target.disabled && (isCardio || drafts.length > 0);

  if (calendar.isLoading && week.length === 0) {
    return (
      <View style={styles.body}>
        <SkeletonRows rows={4} subtitle />
        <Skeleton height={56} radius={radii.pill} />
      </View>
    );
  }

  return (
    <View style={styles.body}>
      <Text variant="footnote" color="secondary">
        {t('swapToday.planned', { day: dayLabel(today), session: currentName })}
      </Text>

      <Section label={t('swapToday.targets')}>
        <View style={[styles.group, { backgroundColor: colors.surfaceNested }]} accessibilityRole="radiogroup" accessibilityLabel={t('swapToday.targets')}>
          {targets.map((o, i) => {
            const name = o.session ? sessionName(o.session) : o.pick === 'cardio' ? t('swapToday.cardio') : t('swapToday.rest');
            const muscles = o.session ? musclesOf(o.session).slice(0, MAX_MUSCLES).map((m) => names.muscle(m)) : [];
            const sub = o.session
              ? o.date
                ? t('swapToday.sessionSub', { day: dayLabel(o.date), muscles: muscles.join(' · ') })
                : muscles.join(' · ')
              : o.pick === 'cardio'
                ? t('swapToday.cardioSub')
                : t('swapToday.restSub');
            const tag = o.session ? tagFor(o.session) : null;
            const tagText = tag ? (tag.ready ? t('swapToday.ready') : t('swapToday.notReady', { muscle: names.muscle(tag.muscle), pct: tag.pct })) : null;
            return (
              <RadioRow
                key={o.key}
                first={i === 0}
                selected={o.key === target?.key}
                disabled={o.disabled}
                title={name}
                sub={sub}
                minHeight={58}
                onPress={() => {
                  haptics.selection();
                  setTargetKey(o.key);
                }}
                trailing={
                  tag && recovery.isLoading ? (
                    <Skeleton width={64} height={22} radius={11} />
                  ) : tag && tagText ? (
                    <View style={[styles.tag, { backgroundColor: tag.ready ? colors.tintSoft : colors.warningSoft }]}>
                      <Text variant="caption" weight="600" color={tag.ready ? colors.tintText : colors.warning}>
                        {tagText}
                      </Text>
                    </View>
                  ) : null
                }
              />
            );
          })}
        </View>
      </Section>

      {exercises.length > 0 ? (
        <Section label={t('swapToday.exercises', { session: targetName })}>
          <View style={[styles.group, { backgroundColor: colors.surfaceNested }]}>
            {exercises.map((e, i) => (
              <View
                key={`${e.exerciseSlug}-${i}`}
                accessible
                accessibilityLabel={[names.exerciseEn(e.exerciseSlug), planText.sets(e), planText.load(e)].filter(Boolean).join(', ')}
                style={[styles.exRow, i > 0 ? { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.separator } : null]}>
                <Thumb slug={e.exerciseSlug} />
                <View style={styles.flex}>
                  <Text variant="subheadline" weight="600" numberOfLines={1}>
                    {names.exerciseEn(e.exerciseSlug)}
                  </Text>
                  {names.exerciseLocal(e.exerciseSlug) ? (
                    <Text variant="caption" color="secondary" numberOfLines={1}>
                      {names.exerciseLocal(e.exerciseSlug)}
                    </Text>
                  ) : null}
                </View>
                <View style={styles.right}>
                  <Text variant="footnote" style={styles.num}>
                    {planText.sets(e)}
                  </Text>
                  {planText.load(e) ? (
                    <Text variant="caption" color="secondary" style={styles.num}>
                      {planText.load(e)}
                    </Text>
                  ) : null}
                </View>
              </View>
            ))}
          </View>
        </Section>
      ) : null}

      {modes.length > 1 ? (
        <Section label={t('swapToday.modes', { session: currentName })}>
          <View style={[styles.group, { backgroundColor: colors.surfaceNested }]} accessibilityRole="radiogroup" accessibilityLabel={t('swapToday.modes', { session: currentName })}>
            {modes.map((m, i) => {
              const text = modeText(m.mode);
              return (
                <RadioRow
                  key={m.mode}
                  first={i === 0}
                  selected={m.mode === mode}
                  disabled={m.disabled}
                  title={text.title}
                  sub={text.sub}
                  minHeight={MIN_TOUCH + 12}
                  onPress={() => {
                    haptics.selection();
                    setChosenMode(m.mode);
                  }}
                />
              );
            })}
          </View>
        </Section>
      ) : null}

      <View
        style={styles.week}
        accessible
        accessibilityRole="image"
        accessibilityLabel={t('swapToday.weekA11y', {
          days: previewWeek.map((d) => `${t(`weekdayShort.${time.isoWeekday(d.date)}` as 'weekdayShort.1')} ${cellLabel(d).text}`).join(', '),
        })}>
        {previewWeek.map((d) => {
          const label = cellLabel(d);
          const ring = changed.has(d.date);
          const dow = t(`weekdayShort.${time.isoWeekday(d.date)}` as 'weekdayShort.1');
          return (
            <View
              key={d.date}
              style={[styles.cell, { backgroundColor: colors.surfaceNested, borderColor: ring ? colors.tint : 'transparent' }]}>
              <Text variant="caption" color="secondary" style={styles.num}>
                {dow} {Number(d.date.slice(8))}
              </Text>
              <Text
                variant="caption"
                weight="700"
                numberOfLines={1}
                color={label.rest ? colors.tertiaryLabel : ring ? colors.tintText : colors.label}>
                {label.text}
              </Text>
            </View>
          );
        })}
      </View>
      <Text variant="footnote" color="secondary" style={styles.note} accessibilityLiveRegion="polite">
        {notes.join(' ')}
      </Text>

      <View style={styles.actions}>
        <Button title={ctaTitle} loading={save.isPending} disabled={!canConfirm || save.isPending} onPress={onConfirm} />
        <Button
          title={hasSession ? t('swapToday.keep', { session: currentName }) : t('swapToday.keepRest')}
          variant="gray"
          onPress={onDone}
        />
      </View>
    </View>
  );
}

function Section({ label, children }: { label: string; children: ReactNode }) {
  return (
    <View style={styles.section}>
      <Text variant="footnote" color="secondary" style={styles.note}>
        {label}
      </Text>
      {children}
    </View>
  );
}

function RadioRow({
  first,
  selected,
  disabled,
  title,
  sub,
  minHeight,
  trailing,
  onPress,
}: {
  first: boolean;
  selected: boolean;
  disabled: boolean;
  title: string;
  sub: string;
  minHeight: number;
  trailing?: ReactNode;
  onPress: () => void;
}) {
  const { colors } = useTheme();
  return (
    <Pressable
      accessibilityRole="radio"
      accessibilityState={{ checked: selected, disabled }}
      accessibilityLabel={`${title}, ${sub}`}
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => [
        styles.row,
        { minHeight, opacity: disabled ? 0.4 : pressed ? 0.7 : 1 },
        first ? null : { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.separator },
      ]}>
      <View style={[styles.radio, { borderColor: selected ? colors.tint : colors.separatorStrong }]}>
        {selected ? <View style={[styles.dot, { backgroundColor: colors.tint }]} /> : null}
      </View>
      <View style={styles.flex}>
        <Text variant="body" weight="600">
          {title}
        </Text>
        <Text variant="footnote" color="secondary">
          {sub}
        </Text>
      </View>
      {trailing}
    </Pressable>
  );
}

/** The exercise picture when one is licensed, else its target muscles. */
function Thumb({ slug }: { slug: string }) {
  const { colors } = useTheme();
  const ex = workout.getExercise(slug);
  return (
    <View style={[styles.thumb, { backgroundColor: colors.surface }]}>
      {hasExerciseMedia(slug) ? (
        <ExerciseThumb slug={slug} size={36} />
      ) : ex ? (
        <MuscleThumb primary={[ex.primaryMuscle]} secondary={ex.secondaryMuscles} height={32} />
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  body: { gap: spacing.md, paddingTop: spacing.xs, paddingBottom: spacing.lg },
  section: { gap: 6 },
  note: { paddingHorizontal: spacing.xs },
  group: { borderRadius: radii.inner, overflow: 'hidden' },
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, paddingHorizontal: spacing.md, paddingVertical: spacing.sm },
  radio: { width: 22, height: 22, borderRadius: 11, borderWidth: 2, alignItems: 'center', justifyContent: 'center' },
  dot: { width: 10, height: 10, borderRadius: 5 },
  flex: { flex: 1, minWidth: 0 },
  tag: { height: 24, borderRadius: radii.pill, paddingHorizontal: 9, alignItems: 'center', justifyContent: 'center' },
  exRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, paddingHorizontal: spacing.md, minHeight: 52, paddingVertical: 6 },
  right: { alignItems: 'flex-end' },
  thumb: { width: 40, height: 40, borderRadius: 10, overflow: 'hidden', alignItems: 'center', justifyContent: 'center' },
  week: { flexDirection: 'row', gap: 4 },
  cell: {
    flex: 1,
    minWidth: 0,
    minHeight: 62,
    borderRadius: 12,
    borderWidth: 1.5,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 2,
    paddingHorizontal: 2,
  },
  num: { fontVariant: ['tabular-nums'] },
  actions: { gap: spacing.sm },
});
