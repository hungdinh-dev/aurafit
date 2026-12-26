/**
 * "Gợi ý thêm" (WRK-40): exercises to add to the session being composed – first one for each muscle
 * it still misses, then one more per muscle. Exercises the user already trains come with their last
 * load. The rules are `suggestExercises` in core.
 */
import { workout } from '@aurafit/core';
import { StyleSheet, View } from 'react-native';

import { Button, Card, PressScale, SymbolIcon, Text, haptics, radii, spacing, useTheme } from '@/ui';

import { hasExerciseMedia } from '../../exerciseMedia';
import { useDayLabels } from '../../calendar/useDayLabels';
import { ExerciseThumb } from '../../components/ExerciseMedia';
import { MuscleThumb } from '../../components/MuscleThumb';
import { usePlanExerciseText } from '../../components/PlanExerciseList';
import { newPlannedExercise } from '../../schedule';
import { gapMuscles } from '../useSuggestions';

const THUMB = 48;

export function SuggestCard({
  name,
  list,
  last,
  onAdd,
}: {
  /** Name of the session. */
  name: string;
  list: readonly workout.ExerciseSuggestion[];
  /** Last load (kg) by exercise. */
  last: Readonly<Record<string, number>>;
  onAdd: (exercises: workout.PlannedExercise[]) => void;
}) {
  const { t, names } = useDayLabels();
  const { colors } = useTheme();
  const text = usePlanExerciseText();
  if (list.length === 0) return null;

  const planned = (slug: string) => workout.fillLoads([newPlannedExercise(slug, 1)], last)[0]!;
  const gaps = list.filter((s) => s.gap);
  const missing = gapMuscles(list).map((m) => names.muscle(m));
  const add = (items: readonly workout.ExerciseSuggestion[]) => {
    haptics.success();
    onAdd(items.map((s) => planned(s.slug)));
  };
  return (
    <Card style={styles.card}>
      <View style={styles.head}>
        <Text variant="headline" accessibilityRole="header">
          {t('setup.suggest.title')}
        </Text>
        <Text variant="footnote" color={missing.length > 0 ? 'warning' : 'secondary'}>
          {missing.length > 0 ? t('setup.suggest.missing', { name, muscles: missing.join(', ') }) : t('setup.suggest.complete', { name })}
        </Text>
      </View>
      <View>
        {list.map((s, i) => {
          const ex = workout.requireExercise(s.slug);
          const e = planned(s.slug);
          const en = names.exerciseEn(s.slug);
          const local = names.exerciseLocal(s.slug);
          const load = text.load(e);
          const rest = ['', text.sets(e), load].filter((x) => x !== null).join(' · ');
          return (
            <PressScale
              key={s.slug}
              accessibilityRole="button"
              accessibilityLabel={[t('setup.suggest.add', { name: en }), local, names.muscle(s.muscle), text.sets(e), load].filter(Boolean).join(', ')}
              onPress={() => add([s])}
              style={[styles.row, i > 0 ? { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.separator } : null]}>
              <View style={[styles.thumb, { backgroundColor: colors.surfaceNested }]}>
                {hasExerciseMedia(s.slug) ? (
                  <ExerciseThumb slug={s.slug} size={THUMB - 4} />
                ) : (
                  <MuscleThumb primary={[ex.primaryMuscle]} secondary={ex.secondaryMuscles} height={THUMB - 8} />
                )}
              </View>
              <View style={styles.texts}>
                <Text variant="body" weight="600" numberOfLines={1}>
                  {en}
                </Text>
                {local ? (
                  <Text variant="footnote" color="secondary" numberOfLines={1}>
                    {local}
                  </Text>
                ) : null}
                <Text variant="footnote" numberOfLines={1} style={styles.num}>
                  <Text variant="footnote" color={s.gap ? 'warning' : 'secondary'}>
                    {names.muscle(s.muscle)}
                  </Text>
                  <Text variant="footnote" color="secondary">
                    {rest}
                  </Text>
                </Text>
              </View>
              <View style={styles.plus}>
                <SymbolIcon name="plus" size={18} color="tint" weight="semibold" />
              </View>
            </PressScale>
          );
        })}
      </View>
      {gaps.length > 1 ? (
        <Button title={t('setup.suggest.addGaps', { count: gaps.length })} symbol="plus" variant="tinted" size="medium" block onPress={() => add(gaps)} />
      ) : null}
    </Card>
  );
}

const styles = StyleSheet.create({
  card: { gap: spacing.sm },
  head: { gap: 2 },
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, minHeight: 72, paddingVertical: spacing.sm },
  thumb: { width: THUMB, height: THUMB, borderRadius: radii.tile + 4, overflow: 'hidden', alignItems: 'center', justifyContent: 'center' },
  texts: { flex: 1, minWidth: 0, gap: 1 },
  num: { fontVariant: ['tabular-nums'] },
  plus: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
});
