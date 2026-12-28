/**
 * Planned exercises of a session (WRK-29, T1b / L2; T1h – WRK-42): picture, English name, the name in
 * the app language under it, and "4 × 8–12" with the load on the right (nothing when no load is set).
 * A long session shows its first four; "Xem N bài nữa" opens the rest. For reading: no divider lines.
 */
import { workout } from '@aurafit/core';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { useFormat } from '@/features/coach/lib/format';
import { PressScale, SymbolIcon, Text, spacing, useTheme } from '@/ui';

import { useCatalogNames } from '../catalog';
import { hasExerciseMedia } from '../exerciseMedia';
import { ExerciseThumb } from './ExerciseMedia';
import { MuscleThumb } from './MuscleThumb';

/** Exercises shown before "Xem N bài nữa". One hidden row would not be worth a tap. */
const FIRST = 4;

/** "8–12" or "10" (same min and max). */
export function repText(e: Pick<workout.PlannedExercise, 'repMin' | 'repMax'>, range: (min: number, max: number) => string) {
  return e.repMin === e.repMax ? String(e.repMin) : range(e.repMin, e.repMax);
}

export function usePlanExerciseText() {
  const { t } = useTranslation('workout');
  const f = useFormat();
  const reps = (e: workout.PlannedExercise) => repText(e, (min, max) => t('schedule.repRange', { min, max }));
  const sets = (e: workout.PlannedExercise) => t('schedule.setsReps', { sets: e.sets, reps: reps(e) });
  const load = (e: workout.PlannedExercise) => {
    if (e.targetLoadKg !== null && e.targetLoadKg > 0) return t('schedule.kg', { value: f.num(e.targetLoadKg, 1) });
    const ex = workout.getExercise(e.exerciseSlug);
    return ex && (ex.equipment === 'bodyweight' || ex.loadStepKg === null) ? t('schedule.bodyweight') : null;
  };
  return { t, f, reps, sets, load };
}

export function PlanExerciseList({ exercises }: { exercises: readonly workout.PlannedExercise[] }) {
  const names = useCatalogNames();
  const text = usePlanExerciseText();
  const { t } = text;
  const [all, setAll] = useState(false);
  const foldable = exercises.length > FIRST + 1;
  const shown = foldable && !all ? exercises.slice(0, FIRST) : exercises;
  return (
    <View>
      {shown.map((e, i) => {
        const title = names.exerciseEn(e.exerciseSlug);
        const local = names.exerciseLocal(e.exerciseSlug);
        const load = text.load(e);
        const a11y = [title, local, text.sets(e), load].filter(Boolean).join(', ');
        return (
          <View key={`${e.exerciseSlug}-${i}`} style={styles.row} accessible accessibilityLabel={a11y}>
            <PlanThumb slug={e.exerciseSlug} />
            <View style={styles.texts}>
              <Text variant="subheadline" weight="600" numberOfLines={1}>
                {title}
              </Text>
              {local ? (
                <Text variant="footnote" color="secondary" numberOfLines={1}>
                  {local}
                </Text>
              ) : null}
            </View>
            <View style={styles.right}>
              <Text variant="subheadline" style={styles.num}>
                {text.sets(e)}
              </Text>
              {load ? (
                <Text variant="footnote" color="secondary" style={styles.num}>
                  {load}
                </Text>
              ) : null}
            </View>
          </View>
        );
      })}
      {foldable ? (
        <PressScale accessibilityRole="button" accessibilityState={{ expanded: all }} onPress={() => setAll((v) => !v)} style={styles.more}>
          <Text variant="subheadline" weight="500" color="secondary">
            {all ? t('train.today.lessExercises') : t('train.today.moreExercises', { count: exercises.length - FIRST })}
          </Text>
          <SymbolIcon name={all ? 'chevron.up' : 'chevron.down'} size={12} color="secondary" weight="semibold" />
        </PressScale>
      ) : null}
    </View>
  );
}

/** The exercise drawing when one is licensed (WRK-32), else its target muscles. */
function PlanThumb({ slug }: { slug: string }) {
  const { colors } = useTheme();
  const ex = workout.getExercise(slug);
  return (
    <View style={[styles.thumb, { backgroundColor: colors.surfaceNested }]}>
      {hasExerciseMedia(slug) ? (
        <ExerciseThumb slug={slug} />
      ) : ex ? (
        <MuscleThumb primary={[ex.primaryMuscle]} secondary={ex.secondaryMuscles} height={40} />
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, minHeight: 60, paddingVertical: 6 },
  thumb: { width: 44, height: 48, borderRadius: 10, alignItems: 'center', justifyContent: 'center', overflow: 'hidden' },
  more: { minHeight: 44, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6 },
  texts: { flex: 1, minWidth: 0, gap: 1 },
  right: { alignItems: 'flex-end', gap: 1 },
  num: { fontVariant: ['tabular-nums'] },
});
