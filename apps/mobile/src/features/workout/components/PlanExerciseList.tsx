/**
 * Planned exercises of a session (WRK-29, T1b / L2): English name, the name in the app language
 * under it, and "4 × 8–12" with the load on the right. Rows are tappable when `onPress` is given
 * (schedule editor opens the load sheet).
 */
import { workout } from '@aurafit/core';
import { useTranslation } from 'react-i18next';
import { Pressable, StyleSheet, View } from 'react-native';

import { useFormat } from '@/features/coach/lib/format';
import { SymbolIcon, Text, spacing, useTheme } from '@/ui';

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

export function PlanExerciseList({
  exercises,
  onPress,
}: {
  exercises: readonly workout.PlannedExercise[];
  onPress?: (index: number) => void;
}) {
  const { colors } = useTheme();
  const names = useCatalogNames();
  const text = usePlanExerciseText();
  return (
    <View>
      {exercises.map((e, i) => {
        const title = names.exerciseEn(e.exerciseSlug);
        const local = names.exerciseLocal(e.exerciseSlug);
        const load = text.load(e);
        const right = (
          <View style={styles.right}>
            <Text variant="subheadline" style={styles.num}>
              {text.sets(e)}
            </Text>
            <Text variant="footnote" color={load && e.targetLoadKg ? 'secondary' : 'tertiary'} style={styles.num}>
              {load ?? text.t('schedule.noLoad')}
            </Text>
          </View>
        );
        const body = (
          <>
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
            {right}
            {onPress ? <SymbolIcon name="chevron.right" size={13} color={colors.tertiaryLabel} /> : null}
          </>
        );
        const style = [styles.row, i > 0 ? { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.separator } : null];
        const a11y = [title, local, text.sets(e), load].filter(Boolean).join(', ');
        return onPress ? (
          <Pressable
            key={`${e.exerciseSlug}-${i}`}
            accessibilityRole="button"
            accessibilityLabel={a11y}
            onPress={() => onPress(i)}
            style={({ pressed }) => [style, pressed ? { opacity: 0.6 } : null]}>
            {body}
          </Pressable>
        ) : (
          <View key={`${e.exerciseSlug}-${i}`} style={style} accessible accessibilityLabel={a11y}>
            {body}
          </View>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, minHeight: 52, paddingVertical: spacing.sm },
  texts: { flex: 1, minWidth: 0, gap: 1 },
  right: { alignItems: 'flex-end', gap: 1 },
  num: { fontVariant: ['tabular-nums'] },
});
