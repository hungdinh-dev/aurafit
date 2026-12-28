import { workout } from '@aurafit/core';
import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { View } from 'react-native';

import { useExerciseContent, useExerciseLogs, useGymProfile } from '@/features/workout/api';
import { useCatalogNames } from '@/features/workout/catalog';
import { EmptyCard, PushedHeader } from '@/features/workout/components/common';
import { ExerciseHistory, asTrendKind } from '@/features/workout/components/ExerciseHistory';
import { ExerciseMedia } from '@/features/workout/components/ExerciseMedia';
import { useFavoriteExercises } from '@/features/workout/favorites';
import { formatClock } from '@/features/workout/format';
import { draftForExercise } from '@/features/workout/sessionLogic';
import { useWorkoutStore } from '@/features/workout/store';
import { useWorkoutFormat } from '@/features/workout/useFormat';
import { useStartWorkout } from '@/features/workout/useWorkoutActions';
import {
  Button,
  Card,
  Chip,
  FadeIn,
  Screen,
  SegmentedControl,
  Skeleton,
  SkeletonCard,
  SkeletonGroup,
  SkeletonText,
  Text,
  haptics,
  radii,
  spacing,
} from '@/ui';

type Tab = 'guide' | 'history';
const GENERIC_STEPS = ['setup', 'brace', 'move', 'finish'] as const;
/** Line widths of the loading guide steps. */
const STEP_SKELETON = ['90%', '75%', '85%', '60%'] as const;

/**
 * Chi tiết bài tập: guide (media, muscles, steps) and the user's history with its progress chart
 * (WRK-07, WRK-43). Opens on the history once the exercise was trained; `?tab=` and `?by=` choose
 * the tab and the day / week / month view.
 */
export default function ExerciseDetailScreen() {
  const params = useLocalSearchParams<{ slug: string; tab?: string; by?: string }>();
  const { slug } = params;
  const { t } = useTranslation('workout');
  const names = useCatalogNames();
  const fmt = useWorkoutFormat();
  const [picked, setTab] = useState<Tab | null>(params.tab === 'history' || params.tab === 'guide' ? params.tab : null);
  const exercise = slug ? workout.getExercise(slug) : undefined;
  const content = useExerciseContent(exercise?.slug);
  const history = useExerciseLogs(exercise?.slug);
  // Null while it is not known yet whether the exercise was ever trained.
  const tab = picked ?? (history.isLoading ? null : history.logs.length > 0 ? 'history' : 'guide');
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

  const name = names.exerciseEn(exercise.slug);
  const local = names.exerciseLocal(exercise.slug);
  const localSteps = (fmt.language === 'vi' ? content.data?.stepsVi : content.data?.stepsEn) ?? [];
  // Library exercises (WRK-32) only have English steps so far: show those, marked, before the generic ones.
  const englishOnly = localSteps.length === 0 && fmt.language !== 'en' && (content.data?.stepsEn.length ?? 0) > 0;
  const steps = englishOnly ? (content.data?.stepsEn ?? []) : localSteps;
  const tips = (fmt.language === 'vi' ? content.data?.tipsVi : content.data?.tipsEn) ?? [];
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
      {local ? (
        <Text variant="subheadline" color="secondary" style={{ marginTop: -spacing.lg }}>
          {local}
        </Text>
      ) : null}
      {tab === null ? (
        <SkeletonCard lines={6} />
      ) : (
        <>
          <SegmentedControl
            options={[
              { value: 'guide', label: t('exercise.guide') },
              { value: 'history', label: t('exercise.history') },
            ]}
            value={tab}
            onChange={setTab}
          />

          {tab === 'guide' ? (
            <>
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
            </>
          ) : (
            <ExerciseHistory
              slug={exercise.slug}
              name={name}
              logs={history.logs}
              isLoading={history.isLoading}
              isError={history.isError}
              onRetry={history.refetch}
              initialKind={asTrendKind(params.by)}
            />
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
