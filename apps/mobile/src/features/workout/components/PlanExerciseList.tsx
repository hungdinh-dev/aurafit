/**
 * Planned exercises of a session (WRK-29, T1b / L2): English name, the name in the app language
 * under it, and "4 × 8–12" with the load on the right (nothing when no load is set). For reading: no
 * divider lines.
 */
import { workout } from '@aurafit/core';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { useFormat } from '@/features/coach/lib/format';
import { Text, spacing } from '@/ui';

import { useCatalogNames } from '../catalog';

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
  return (
    <View>
      {exercises.map((e, i) => {
        const title = names.exerciseEn(e.exerciseSlug);
        const local = names.exerciseLocal(e.exerciseSlug);
        const load = text.load(e);
        const a11y = [title, local, text.sets(e), load].filter(Boolean).join(', ');
        return (
          <View key={`${e.exerciseSlug}-${i}`} style={styles.row} accessible accessibilityLabel={a11y}>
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
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, minHeight: 48, paddingVertical: 6 },
  texts: { flex: 1, minWidth: 0, gap: 1 },
  right: { alignItems: 'flex-end', gap: 1 },
  num: { fontVariant: ['tabular-nums'] },
});
