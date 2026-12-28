/**
 * "Đổi bài" of a saved workout (WRK-39, first part): pick the exercise logged by mistake, then the one
 * really trained (closest exercises first, or the whole library), then confirm. Load, reps and set
 * order stay as logged.
 */
import { workout } from '@aurafit/core';
import { router, useIsFocused } from 'expo-router';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { BottomSheet, Button, GlassButton, GroupedList, ListRow, SymbolIcon, Text, haptics, radii, spacing, useTheme } from '@/ui';

import { useReplaceSessionExercise } from '../api';
import { useCatalogNames } from '../catalog';
import { swapProblem, useSwapPick } from '../sessionSwap';
import { ExerciseThumb } from './ExerciseMedia';

const SUGGESTIONS = 5;

export interface SwapExercise {
  slug: string;
  sets: number;
}

export function SwapSavedSheet({
  visible,
  sessionId,
  exercises,
  onClose,
}: {
  visible: boolean;
  sessionId: string;
  exercises: readonly SwapExercise[];
  onClose: () => void;
}) {
  const { t } = useTranslation(['workout', 'common']);
  const { colors } = useTheme();
  const names = useCatalogNames();
  const replace = useReplaceSessionExercise();
  const pick = useSwapPick();
  // Out of the way while the library is open on top of the summary.
  const focused = useIsFocused();
  const fromLibrary = pick.target?.sessionId === sessionId && pick.to ? pick.target.from : null;
  const [chosen, setChosen] = useState<string | null>(null);
  const [target, setTarget] = useState<string | null>(null);

  const only = exercises.length === 1 ? exercises[0]!.slug : null;
  const wanted = fromLibrary ?? chosen ?? only;
  const from = exercises.find((e) => e.slug === wanted) ?? null;
  const to = fromLibrary ? pick.to : target;
  const slugs = exercises.map((e) => e.slug);
  const problem = from && to ? swapProblem(from.slug, to, slugs) : null;
  const sub = (slug: string) => {
    const ex = workout.getExercise(slug);
    return [names.exerciseLocal(slug), ex ? names.equipment(ex.equipment) : null].filter(Boolean).join(' · ');
  };

  const reset = () => {
    setChosen(null);
    setTarget(null);
    pick.clear();
    replace.reset();
  };
  const close = () => {
    if (replace.isPending) return;
    reset();
    onClose();
  };
  const back = () => {
    replace.reset();
    pick.clear();
    // The exercise stays chosen when the library pick is dropped.
    if (to) {
      if (from) setChosen(from.slug);
      setTarget(null);
    } else setChosen(null);
  };
  const searchLibrary = () => {
    if (!from) return;
    pick.open(sessionId, from.slug);
    router.push({ pathname: '/exercises', params: { pick: 'replace' } });
  };
  const save = async () => {
    if (!from || !to || problem) return;
    try {
      await replace.mutateAsync({ sessionId, from: from.slug, to });
      haptics.success();
      reset();
      onClose();
    } catch {
      haptics.error();
    }
  };

  const thumb = (slug: string) => (
    <View style={[styles.thumb, { backgroundColor: colors.surfaceNested }]}>
      <ExerciseThumb slug={slug} size={36} />
    </View>
  );
  const canGoBack = to !== null || (from !== null && only === null);

  return (
    <BottomSheet
      visible={visible && focused}
      onClose={close}
      title={t('workout:summary.swap.title')}
      maxHeight={0.9}
      headerRight={<GlassButton symbol="xmark" size={36} accessibilityLabel={t('workout:state.close')} onPress={close} />}>
      <View style={styles.body}>
        {!from ? (
          <>
            <Text variant="footnote" color="secondary">
              {t('workout:summary.swap.which')}
            </Text>
            <GroupedList>
              {exercises.map((e) => (
                <ListRow
                  key={e.slug}
                  title={names.exerciseEn(e.slug)}
                  subtitle={names.exerciseLocal(e.slug) ?? undefined}
                  value={t('workout:summary.exercises.setsDone', { count: e.sets })}
                  chevron
                  onPress={() => {
                    haptics.selection();
                    setChosen(e.slug);
                  }}
                />
              ))}
            </GroupedList>
          </>
        ) : !to ? (
          <>
            <Text variant="footnote" color="secondary">
              {t('workout:summary.swap.into', { name: names.exerciseEn(from.slug), count: from.sets })}
            </Text>
            <GroupedList header={t('workout:summary.swap.similar')}>
              {workout.findSimilarExercises(from.slug, { limit: SUGGESTIONS, excludeSlugs: slugs }).map((c) => (
                <ListRow
                  key={c.slug}
                  title={names.exerciseEn(c.slug)}
                  subtitle={sub(c.slug)}
                  chevron
                  onPress={() => {
                    haptics.selection();
                    setTarget(c.slug);
                  }}
                />
              ))}
            </GroupedList>
            <Button title={t('workout:summary.swap.library')} variant="gray" symbol="magnifyingglass" onPress={searchLibrary} />
          </>
        ) : (
          <>
            <View style={[styles.pair, { backgroundColor: colors.surfaceNested }]}>
              <View style={styles.row}>
                {thumb(from.slug)}
                <Text variant="subheadline" color="secondary" style={styles.flex}>
                  {names.exerciseEn(from.slug)}
                </Text>
              </View>
              <SymbolIcon name="chevron.down" size={16} color="secondary" />
              <View style={styles.row}>
                {thumb(to)}
                <View style={styles.flex}>
                  <Text variant="headline">{names.exerciseEn(to)}</Text>
                  <Text variant="footnote" color="secondary">
                    {sub(to)}
                  </Text>
                </View>
              </View>
            </View>
            <Text variant="footnote" color={problem ? 'destructive' : 'secondary'} accessibilityLiveRegion="polite">
              {problem ? t(`workout:summary.swap.problem.${problem}`) : t('workout:summary.swap.note', { count: from.sets })}
            </Text>
            {replace.isError ? (
              <Text variant="footnote" color="destructive" accessibilityLiveRegion="polite">
                {t('workout:summary.swap.error')}
              </Text>
            ) : null}
            <Button
              title={t('workout:summary.swap.cta', { count: from.sets })}
              loading={replace.isPending}
              disabled={!!problem}
              onPress={() => void save()}
            />
          </>
        )}
        {canGoBack ? (
          <Button title={t('workout:summary.swap.back')} variant="plain" size="medium" block disabled={replace.isPending} onPress={back} />
        ) : null}
      </View>
    </BottomSheet>
  );
}

const styles = StyleSheet.create({
  body: { gap: spacing.md, paddingBottom: spacing.lg },
  flex: { flex: 1, minWidth: 0 },
  pair: { borderRadius: radii.inner, padding: spacing.lg, gap: spacing.sm },
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  thumb: { width: 40, height: 44, borderRadius: 10, overflow: 'hidden', alignItems: 'center', justifyContent: 'center' },
});
