/**
 * Sửa buổi (WRK-34, screen L2b): parts of the session editor – the start-time pill (opens L1f2),
 * the "order changed" banner with "Hoàn tác", and an exercise row for the drag list: ⋮⋮ grip, form
 * picture, English name with the Vietnamese name under it, sets × reps · load, and a ↑1 / ↓1 tag
 * after a move.
 */
import { time, workout } from '@aurafit/core';
import { Pressable, StyleSheet, View } from 'react-native';

import { PressScale, SymbolIcon, Text, radii, spacing, useTheme } from '@/ui';

import { useCatalogNames } from '../catalog';
import { hasExerciseMedia } from '../exerciseMedia';
import { clockToMin } from '../calendar/timeGrid';
import { ExerciseThumb } from './ExerciseMedia';
import { MuscleThumb } from './MuscleThumb';
import { usePlanExerciseText } from './PlanExerciseList';

const THUMB = 56;

/** "18:00 – 18:55" pill, or "Đặt giờ tập" when the session has no start time. */
export function StartTimePill({
  startTime,
  minutes,
  onPress,
}: {
  startTime: string | null;
  minutes: number;
  onPress: () => void;
}) {
  const { t } = usePlanExerciseText();
  const { colors } = useTheme();
  const start = clockToMin(startTime);
  const from = start === null ? null : time.formatTimeOfDay(start);
  const to = start === null ? null : time.formatTimeOfDay(start + minutes);
  return (
    <PressScale
      accessibilityRole="button"
      accessibilityLabel={from && to ? t('schedule.order.time', { from, to }) : t('schedule.order.setTimeA11y')}
      onPress={onPress}
      style={[styles.pill, { backgroundColor: start === null ? colors.tintSoft : colors.fill }]}>
      <SymbolIcon name="clock" size={16} color={start === null ? 'tint' : 'label'} />
      <Text variant="subheadline" weight="600" color={start === null ? colors.tintText : 'label'} style={styles.num}>
        {from && to ? `${from} – ${to}` : t('schedule.order.setTime')}
      </Text>
    </PressScale>
  );
}

/** "Đã đổi thứ tự · bấm Lưu để chọn buổi áp dụng" + "Hoàn tác". */
export function OrderChangedBanner({ onUndo }: { onUndo: () => void }) {
  const { t } = usePlanExerciseText();
  const { colors } = useTheme();
  return (
    <View style={[styles.banner, { backgroundColor: colors.tintSoft }]} accessibilityLiveRegion="polite">
      <Text variant="subheadline" weight="600" color={colors.tintText} style={styles.flex}>
        {t('schedule.order.changed')}
      </Text>
      <Pressable
        accessibilityRole="button"
        onPress={onUndo}
        hitSlop={6}
        style={({ pressed }) => [styles.undo, pressed ? { opacity: 0.6 } : null]}>
        <Text variant="subheadline" weight="600" color="tint">
          {t('schedule.order.undo')}
        </Text>
      </Pressable>
    </View>
  );
}

/** One exercise of the editor's drag list. `moved`: places moved since the last save (+ up, − down). */
export function ScheduleExerciseRow({
  exercise: e,
  index,
  handle,
  moved,
  first,
  onPress,
}: {
  exercise: workout.PlannedExercise;
  index: number;
  handle: React.ReactNode;
  moved: number;
  first: boolean;
  onPress: () => void;
}) {
  const { colors } = useTheme();
  const names = useCatalogNames();
  const text = usePlanExerciseText();
  const { t } = text;
  const en = names.exerciseEn(e.exerciseSlug);
  const local = names.exerciseLocal(e.exerciseSlug);
  const load = text.load(e) ?? t('schedule.noLoad');
  const ex = workout.getExercise(e.exerciseSlug);
  const movedText = moved > 0 ? `↑ ${moved}` : moved < 0 ? `↓ ${-moved}` : null;
  const movedA11y =
    moved > 0 ? t('schedule.order.movedUp', { n: moved }) : moved < 0 ? t('schedule.order.movedDown', { n: -moved }) : null;
  const a11y = [`${index + 1}. ${en}`, local, text.sets(e), load, movedA11y].filter(Boolean).join(', ');
  return (
    <View style={[styles.row, first ? null : { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.separator }]}>
      {handle}
      <View style={[styles.thumb, { backgroundColor: colors.surfaceNested }]}>
        {hasExerciseMedia(e.exerciseSlug) ? (
          <ExerciseThumb slug={e.exerciseSlug} size={THUMB - 4} />
        ) : ex ? (
          <MuscleThumb primary={[ex.primaryMuscle]} secondary={ex.secondaryMuscles} height={THUMB - 8} />
        ) : null}
      </View>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={a11y}
        accessibilityHint={t('schedule.order.rowHint')}
        onPress={onPress}
        style={({ pressed }) => [styles.main, pressed ? { opacity: 0.6 } : null]}>
        <View style={styles.texts}>
          <View style={styles.nameRow}>
            <Text variant="caption" color="tertiary" style={styles.num}>
              {String(index + 1)}
            </Text>
            <Text variant="body" weight="600" numberOfLines={1} style={styles.flex}>
              {en}
            </Text>
          </View>
          {local ? (
            <Text variant="footnote" color="secondary" numberOfLines={1}>
              {local}
            </Text>
          ) : null}
          <Text variant="footnote" style={styles.num} numberOfLines={1}>
            {text.sets(e)}
            <Text variant="footnote" color="secondary"> · {load}</Text>
          </Text>
        </View>
        {movedText ? (
          <View style={[styles.tag, { backgroundColor: colors.tintSoft }]}>
            <Text variant="caption" weight="600" color={colors.tintText} style={styles.num}>
              {movedText}
            </Text>
          </View>
        ) : null}
        <SymbolIcon name="chevron.right" size={13} color={colors.tertiaryLabel} />
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  num: { fontVariant: ['tabular-nums'] },
  pill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs + 2,
    minHeight: 44,
    paddingHorizontal: spacing.md,
    borderRadius: radii.pill,
    alignSelf: 'flex-start',
  },
  banner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    minHeight: 48,
    paddingLeft: spacing.md + 2,
    paddingRight: spacing.xs,
    paddingVertical: spacing.xs + 2,
    borderRadius: radii.inner,
  },
  undo: { minHeight: 44, justifyContent: 'center', paddingHorizontal: spacing.sm },
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, minHeight: 76, paddingVertical: spacing.sm },
  thumb: { width: THUMB, height: THUMB, borderRadius: radii.tile + 4, overflow: 'hidden', alignItems: 'center', justifyContent: 'center' },
  main: { flex: 1, minWidth: 0, minHeight: 56, flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  texts: { flex: 1, minWidth: 0, gap: 1 },
  nameRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.xs + 2 },
  tag: { borderRadius: radii.tile, paddingHorizontal: spacing.xs + 2, paddingVertical: 2 },
});
