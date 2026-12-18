import { workout } from '@aurafit/core';
import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { View } from 'react-native';

import { useExerciseContent, useExerciseHistory, useGymProfile, usePersonalBests } from '@/features/workout/api';
import { useCatalogNames } from '@/features/workout/catalog';
import { EmptyCard, PushedHeader } from '@/features/workout/components/common';
import { ExerciseMedia } from '@/features/workout/components/ExerciseMedia';
import { useFavoriteExercises } from '@/features/workout/favorites';
import { formatClock, formatShortDate } from '@/features/workout/format';
import { draftForExercise } from '@/features/workout/sessionLogic';
import { useWorkoutStore } from '@/features/workout/store';
import { useWorkoutFormat } from '@/features/workout/useFormat';
import { useStartWorkout } from '@/features/workout/useWorkoutActions';
import {
  Button,
  Card,
  Chip,
  FadeIn,
  GroupedList,
  ListRow,
  Screen,
  SegmentedControl,
  Skeleton,
  SkeletonGroup,
  SkeletonRows,
  SkeletonText,
  Text,
  haptics,
  radii,
  spacing,
  useTheme,
} from '@/ui';

type Tab = 'guide' | 'history';
const GENERIC_STEPS = ['setup', 'brace', 'move', 'finish'] as const;
/** Line widths of the loading guide steps. */
const STEP_SKELETON = ['90%', '75%', '85%', '60%'] as const;

/** Chi tiết bài tập – ExerciseDetail mockup: media placeholder, muscles, guide, history / PR (WRK-07). */
export default function ExerciseDetailScreen() {
  const { slug } = useLocalSearchParams<{ slug: string }>();
  const { t } = useTranslation('workout');
  const names = useCatalogNames();
  const { colors } = useTheme();
  const fmt = useWorkoutFormat();
  const [tab, setTab] = useState<Tab>('guide');
  const exercise = slug ? workout.getExercise(slug) : undefined;
  const content = useExerciseContent(exercise?.slug);
  const history = useExerciseHistory(exercise?.slug);
  const bests = usePersonalBests(exercise?.slug);
  const active = useWorkoutStore((s) => s.active);
  const kind = useWorkoutStore((s) => s.profileKind);
  const { profile } = useGymProfile(kind);
  const starter = useStartWorkout();
  const fav = useFavoriteExercises();

  if (!exercise) {
    return (
      <Screen title={t('library.title')}>
        <PushedHeader />
        <EmptyCard symbol="questionmark.circle" body={t('library.empty')} />
      </Screen>
    );
  }

  const name = names.exercise(exercise.slug);
  const localSteps = (fmt.language === 'vi' ? content.data?.stepsVi : content.data?.stepsEn) ?? [];
  // Library exercises (WRK-32) only have English steps so far: show those, marked, before the generic ones.
  const englishOnly = localSteps.length === 0 && fmt.language !== 'en' && (content.data?.stepsEn.length ?? 0) > 0;
  const steps = englishOnly ? (content.data?.stepsEn ?? []) : localSteps;
  const tips = (fmt.language === 'vi' ? content.data?.tipsVi : content.data?.tipsEn) ?? [];
  const best = history.data ? workout.bestEstimatedOneRm(history.data.logs) : null;
  const maxLoad = bests.data?.max_load;
  /** PR / 1RM fall back to the history when there is no record row, so both must be loaded. */
  const recordsLoading = bests.isLoading || history.isLoading;
  const defaultsKey =
    exercise.measure === 'time' ? 'exercise.defaultsTime' : exercise.measure === 'distance' ? 'exercise.defaultsDistance' : 'exercise.defaults';

  const add = () => {
    if (active) {
      haptics.success();
      const state = useWorkoutStore.getState();
      state.setExercises((l) => [...l, draftForExercise(exercise.slug, active.inventory)]);
      state.setCurrent(active.exercises.length);
      router.push({ pathname: '/workout/[sessionId]', params: { sessionId: active.id } });
      return;
    }
    const d = draftForExercise(exercise.slug, profile.inventory);
    void starter.start({
      title: name,
      exercises: [
        {
          exerciseSlug: d.slug,
          sortOrder: 1,
          sets: d.sets.length,
          repMin: d.repMin,
          repMax: d.repMax,
          targetRir: d.targetRir,
          restSec: d.restSec,
          targetLoadKg: null,
          backupExerciseSlug: d.backupSlug,
          isExtra: false,
        },
      ],
      profile,
      plannedSessionId: null,
      programId: null,
      rotationIndex: null,
      rotationCount: null,
      readiness: null,
    });
  };

  const isFav = fav.isFavorite(exercise.slug);

  return (
    <Screen title={name} eyebrow={`${names.equipment(exercise.equipment)} · ${t(`level.${exercise.level}`)}`}>
      <PushedHeader />
      {content.isLoading ? (
        <SkeletonGroup>
          <Skeleton height={200} radius={radii.inner} />
        </SkeletonGroup>
      ) : (
        <FadeIn>
          <ExerciseMedia slug={exercise.slug} mediaUrl={content.data?.mediaUrl} accessibilityLabel={name} />
        </FadeIn>
      )}

      <Button
        title={isFav ? t('library.favOn') : t('library.favOff')}
        symbol={isFav ? 'star.fill' : 'star'}
        variant={isFav ? 'tinted' : 'gray'}
        size="small"
        accessibilityLabel={t(isFav ? 'library.removeFavorite' : 'library.addFavorite', { name })}
        onPress={() => {
          haptics.selection();
          fav.toggle(exercise.slug);
        }}
        style={{ alignSelf: 'flex-start' }}
      />

      <View className="flex-row flex-wrap" style={{ gap: spacing.sm }}>
        <Chip label={`${t('exercise.primary')}: ${names.muscle(exercise.primaryMuscle)}`} selected />
        {exercise.secondaryMuscles.map((m) => (
          <Chip key={m} label={names.muscle(m)} />
        ))}
      </View>
      <Text variant="footnote" color="secondary">
        {t(`exercise.mechanic.${exercise.mechanic}`)} ·{' '}
        {t(defaultsKey as 'exercise.defaults', {
          min: exercise.defaultRepMin,
          max: exercise.defaultRepMax,
          rest: formatClock(exercise.defaultRestSec),
        })}
      </Text>

      <SegmentedControl
        options={[
          { value: 'guide', label: t('exercise.guide') },
          { value: 'history', label: t('exercise.history') },
        ]}
        value={tab}
        onChange={setTab}
      />

      {tab === 'guide' ? (
        <Card style={{ gap: spacing.md }}>
          {content.isLoading ? (
            <SkeletonGroup style={{ gap: spacing.md }}>
              {STEP_SKELETON.map((w, i) => (
                <View key={i} className="flex-row" style={{ gap: spacing.md }}>
                  <SkeletonText variant="headline" width={14} style={{ width: 20 }} />
                  <SkeletonText variant="subheadline" width={w} style={{ flex: 1 }} />
                </View>
              ))}
            </SkeletonGroup>
          ) : (
            <FadeIn style={{ gap: spacing.md }}>
              {englishOnly ? (
                <Text variant="footnote" color="secondary">
                  {t('exercise.stepsEnglish')}
                </Text>
              ) : null}
              {(steps.length ? steps : GENERIC_STEPS.map((k) => t(`exercise.steps.${k}`))).map((s, i) => (
                <View key={i} className="flex-row" style={{ gap: spacing.md }}>
                  <Text variant="headline" color="tint" style={{ width: 20 }}>
                    {i + 1}
                  </Text>
                  <Text variant="subheadline" style={{ flex: 1 }}>
                    {s}
                  </Text>
                </View>
              ))}
              {tips.map((tip, i) => (
                <Text key={`tip-${i}`} variant="footnote" color="secondary">
                  • {tip}
                </Text>
              ))}
            </FadeIn>
          )}
        </Card>
      ) : (
        <>
          <GroupedList>
            <ListRow
              icon="trophy.fill"
              iconColor={colors.icon.orange}
              title={t('exercise.pr')}
              value={
                recordsLoading
                  ? undefined
                  : maxLoad != null
                    ? fmt.kg(maxLoad)
                    : best
                      ? `${fmt.kg(best.set.loadKg)} × ${best.set.reps ?? 0}`
                      : '—'
              }
              trailing={recordsLoading ? <SkeletonText variant="subheadline" width={56} /> : undefined}
            />
            <ListRow
              icon="chart.line.uptrend.xyaxis"
              iconColor={colors.icon.green}
              title={t('exercise.oneRm')}
              value={
                recordsLoading
                  ? undefined
                  : bests.data?.est_1rm != null
                    ? fmt.kg(bests.data.est_1rm)
                    : best
                      ? fmt.kg(best.oneRmKg)
                      : '—'
              }
              trailing={recordsLoading ? <SkeletonText variant="subheadline" width={56} /> : undefined}
            />
          </GroupedList>
          {history.isLoading ? (
            <SkeletonRows rows={3} subtitle />
          ) : (
            <FadeIn>
              <GroupedList footer={history.data?.entries.length ? undefined : t('exercise.noHistory')}>
                {(history.data?.entries ?? []).map((h) => (
                  <ListRow
                    key={h.sessionId}
                    title={formatShortDate(h.date, fmt.language)}
                    subtitle={h.sets.map((s) => `${s.loadKg === null ? '—' : fmt.num(s.loadKg)} × ${s.reps ?? 0}`).join(' · ')}
                    onPress={() => router.push({ pathname: '/workout/summary/[sessionId]', params: { sessionId: h.sessionId } })}
                  />
                ))}
              </GroupedList>
            </FadeIn>
          )}
        </>
      )}

      <Button
        title={t('exercise.add')}
        symbol="plus.circle.fill"
        loading={starter.isPending}
        onPress={add}
      />
    </Screen>
  );
}
