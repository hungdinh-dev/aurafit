/**
 * "Lấy từ buổi đã tập" (WRK-40): the finished workouts of the last weeks; picking one copies its
 * exercises, sets and most used loads into the session being composed. Workouts of the same body part
 * come first.
 */
import { workout } from '@aurafit/core';
import { StyleSheet, View } from 'react-native';

import { BottomSheet, GlassButton, GroupedList, ListRow, SkeletonRows, Text, spacing } from '@/ui';

import type { PastWorkout } from '../../calendar/timeBlocks';
import { useDayLabels } from '../../calendar/useDayLabels';
import { SPLIT_NAME, splitTag, type SplitTag } from '../../split';

const MAX_ROWS = 15;
/** Splits that train the same muscles as the session being composed. */
const SIMILAR: Record<workout.PersonalSplit, readonly SplitTag[]> = {
  push: ['push'],
  pull: ['pull'],
  legs: ['legs', 'lower'],
  lower: ['legs', 'lower'],
  upper: ['upper', 'push', 'pull'],
  full: ['full'],
  chest: ['push'],
  back: ['pull'],
  shoulders: ['push', 'upper'],
  arms: ['upper', 'push', 'pull'],
  glutes: ['legs', 'lower'],
  core: [],
};

export function PastWorkoutSheet({
  visible,
  split,
  workouts,
  sets,
  loading,
  onPick,
  onClose,
}: {
  visible: boolean;
  split: workout.PersonalSplit;
  workouts: readonly PastWorkout[];
  sets: readonly workout.SetLog[];
  loading: boolean;
  onPick: (exercises: workout.PlannedExercise[]) => void;
  onClose: () => void;
}) {
  const { t, names, dayLabel } = useDayLabels();
  const rows = workouts
    .map((w) => {
      const exercises = workout.plannedFromSets(sets.filter((s) => s.sessionId === w.id));
      // From the muscles trained, not the planned name: a swapped day keeps the name of the plan.
      return { w, exercises, similar: SIMILAR[split].includes(splitTag({ name: '', exercises }, 'ppl')) };
    })
    .filter((r) => r.exercises.length > 0)
    .sort((a, b) => Number(b.similar) - Number(a.similar) || (a.w.startedAt < b.w.startedAt ? 1 : -1))
    .slice(0, MAX_ROWS);
  const row = (r: (typeof rows)[number]) => (
    <ListRow
      key={r.w.id}
      title={dayLabel(r.w.localDate)}
      subtitle={r.exercises.map((e) => names.exerciseEn(e.exerciseSlug)).join(' · ')}
      value={t('setup.past.count', { count: r.exercises.length })}
      onPress={() => onPick(r.exercises)}
    />
  );
  const similar = rows.filter((r) => r.similar);
  const others = rows.filter((r) => !r.similar);
  return (
    <BottomSheet
      visible={visible}
      onClose={onClose}
      title={t('setup.past.title')}
      maxHeight={0.9}
      headerRight={<GlassButton symbol="xmark" size={36} accessibilityLabel={t('state.close')} onPress={onClose} />}>
      <View style={styles.body}>
        <Text variant="footnote" color="secondary">
          {t('setup.past.note', { name: SPLIT_NAME[split] })}
        </Text>
        {loading ? (
          <SkeletonRows rows={4} subtitle />
        ) : rows.length === 0 ? (
          <Text variant="subheadline" color="secondary" align="center" style={styles.empty}>
            {t('setup.past.empty')}
          </Text>
        ) : (
          <>
            {similar.length > 0 ? <GroupedList header={t('setup.past.similar')}>{similar.map(row)}</GroupedList> : null}
            {others.length > 0 ? <GroupedList header={t('setup.past.others')}>{others.map(row)}</GroupedList> : null}
          </>
        )}
      </View>
    </BottomSheet>
  );
}

const styles = StyleSheet.create({
  body: { gap: spacing.md, paddingBottom: spacing.lg },
  empty: { paddingVertical: spacing.xl },
});
