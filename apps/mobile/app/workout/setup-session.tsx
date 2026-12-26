import { time, workout } from '@aurafit/core';
import { router, useLocalSearchParams, type Href } from 'expo-router';
import { useState } from 'react';
import { StyleSheet } from 'react-native';

import { usePastWorkouts } from '@/features/workout/calendar/api';
import { useDayLabels } from '@/features/workout/calendar/useDayLabels';
import { ErrorCard, PushedHeader } from '@/features/workout/components/common';
import { LoadSheetBody } from '@/features/workout/components/LoadSheet';
import { usePlanExerciseText } from '@/features/workout/components/PlanExerciseList';
import { ScheduleExerciseRow } from '@/features/workout/components/ScheduleDayParts';
import { moveItem, rowKeys } from '@/features/workout/schedule';
import { PastWorkoutSheet } from '@/features/workout/setup/components/PastWorkoutSheet';
import { SuggestCard } from '@/features/workout/setup/components/SuggestCard';
import { useSetupStore } from '@/features/workout/setup/store';
import { useSetup } from '@/features/workout/setup/useSetup';
import { LAST_LOAD_DAYS, useSuggestions } from '@/features/workout/setup/useSuggestions';
import { SPLIT_NAME } from '@/features/workout/split';
import { BottomSheet, Button, Card, DragList, GlassButton, GroupedList, ListRow, Screen, SkeletonCard, Text, dialog, haptics, spacing } from '@/ui';

/**
 * Soạn buổi (WRK-40, step 1 of Thiết lập lịch, `?split=push`): the exercises of one session, their
 * order, sets, reps, rest and fixed load, and what to add for the muscles it misses. Every change is kept in the setup draft on this device; it
 * reaches the program with "Dùng lịch này". The list can be copied from a finished workout.
 */
export default function SetupSessionScreen() {
  const params = useLocalSearchParams<{ split?: string }>();
  const split = workout.PERSONAL_SPLITS.find((s) => s === params.split) ?? 'push';
  const { t, names } = useDayLabels();
  const text = usePlanExerciseText();
  const setup = useSetup();
  const training = useSuggestions(setup.equipment);
  const past = usePastWorkouts(time.addDays(setup.today, -LAST_LOAD_DAYS));
  const { last } = training;
  const { setSession, resetSession, addExtra, removeExtra } = useSetupStore.getState();

  const added = setup.sessions.map((s) => s.split).filter((s) => (workout.EXTRA_SPLITS as readonly string[]).includes(s));
  const isExtra = added.includes(split);
  // Not on the page: a link to a type that was removed. It comes back with the first change.
  const session = setup.sessions.find((s) => s.split === split) ?? { split, origin: 'suggested' as const, exercises: [] };
  const { exercises } = session;
  const change = (list: readonly workout.PlannedExercise[]) => {
    if ((workout.EXTRA_SPLITS as readonly string[]).includes(split) && !isExtra) addExtra(split, added);
    setSession(split, list);
  };

  const [open, setOpen] = useState(false);
  const [shown, setShown] = useState(0);
  const [dragging, setDragging] = useState(false);
  const [pastOpen, setPastOpen] = useState(false);
  const current = exercises[shown] ?? null;
  const update = (patch: Partial<workout.PlannedExercise>) => change(exercises.map((e, i) => (i === shown ? { ...e, ...patch } : e)));

  const keys = rowKeys(exercises.map((e) => e.exerciseSlug));
  const name = SPLIT_NAME[split];
  const suggestions = training.suggest(session);
  const leave = () => (router.canGoBack() ? router.back() : router.replace('/workout/setup' as Href));
  const missing = workout.missingLoads(exercises);
  const filled = workout.fillLoads(exercises, last);
  const fillCount = missing - workout.missingLoads(filled);

  const remove = async () => {
    const ok = await dialog.confirm({
      title: t('setup.add.removeTitle', { name }),
      message: t('setup.add.removeBody'),
      confirmLabel: t('setup.add.removeConfirm'),
      cancelLabel: t('state.cancel'),
      destructive: true,
    });
    if (!ok) return;
    leave();
    removeExtra(split, added);
  };
  const copyPast = async (list: workout.PlannedExercise[]) => {
    // On web a dialog opens under an open sheet: close the sheet first.
    setPastOpen(false);
    if (exercises.length > 0) {
      const ok = await dialog.confirm({
        title: t('setup.past.replaceTitle', { name }),
        message: t('setup.past.replaceBody', { count: exercises.length }),
        confirmLabel: t('setup.past.replace'),
        cancelLabel: t('state.cancel'),
      });
      if (!ok) return;
    }
    change(list);
    haptics.success();
  };

  return (
    <>
      <Screen title={name} scrollProps={{ scrollEnabled: !dragging }}>
        <PushedHeader />
        {setup.isLoading ? (
          <SkeletonCard lines={6} />
        ) : setup.isError ? (
          <ErrorCard onRetry={setup.refetch} />
        ) : (
          <>
            <Text variant="subheadline" color="secondary" style={styles.pad}>
              {[
                t(`schedule.edit.sub.${split}`),
                t('setup.sessions.meta', { count: exercises.length, minutes: workout.estimateSessionMinutes(exercises) }),
              ].join(' · ')}
            </Text>
            <Card style={styles.card}>
              <Text variant="footnote" weight="600" color="secondary">
                {exercises.length > 1 ? t('schedule.order.header') : t('schedule.exercises')}
              </Text>
              {exercises.length === 0 ? (
                <Text variant="subheadline" color="secondary">
                  {t('schedule.empty')}
                </Text>
              ) : (
                <DragList
                  data={exercises}
                  keyExtractor={(_, i) => keys[i] ?? String(i)}
                  onReorder={(from, to) => change(moveItem(exercises, from, to - from))}
                  handleLabel={(e) => t('schedule.order.handle', { name: names.exerciseEn(e.exerciseSlug) })}
                  moveUpLabel={t('schedule.order.moveUp')}
                  moveDownLabel={t('schedule.order.moveDown')}
                  onDragStateChange={setDragging}
                  renderItem={({ item, index, handle }) => (
                    <ScheduleExerciseRow
                      exercise={item}
                      index={index}
                      handle={handle}
                      first={index === 0}
                      moved={0}
                      onPress={() => {
                        setShown(index);
                        setOpen(true);
                      }}
                    />
                  )}
                />
              )}
              <Button
                title={t('schedule.add')}
                symbol="plus"
                variant="tinted"
                size="medium"
                onPress={() => {
                  // The library adds to the draft, so the list shown here has to be in it first.
                  if (session.origin !== 'edited') change(exercises);
                  router.push(`/exercises?pick=setup&split=${split}` as Href);
                }}
              />
            </Card>
            {training.isLoading ? (
              <SkeletonCard lines={3} />
            ) : (
              <SuggestCard name={name} list={suggestions} last={last} onAdd={(list) => change([...exercises, ...list])} />
            )}

            <GroupedList footer={missing > 0 ? t('setup.session.loadNote', { count: missing }) : t('setup.session.loadDone')}>
              {fillCount > 0 ? (
                <ListRow
                  icon="clock"
                  title={t('setup.sessions.fill')}
                  value={t('setup.past.count', { count: fillCount })}
                  chevron={false}
                  onPress={() => {
                    change(filled);
                    haptics.success();
                  }}
                />
              ) : null}
              <ListRow icon="list.bullet.rectangle" title={t('setup.past.title')} onPress={() => setPastOpen(true)} />
              {session.origin === 'edited' ? (
                <ListRow
                  icon="arrow.clockwise"
                  title={t('setup.session.reset')}
                  subtitle={t('setup.session.resetSub')}
                  chevron={false}
                  onPress={() => {
                    haptics.selection();
                    resetSession(split);
                  }}
                />
              ) : null}
              {isExtra ? <ListRow icon="trash" title={t('setup.add.remove', { name })} chevron={false} onPress={() => void remove()} /> : null}
            </GroupedList>
            <Button title={t('schedule.done')} onPress={leave} />
            <Text variant="footnote" color="secondary" align="center">
              {t('setup.draftNote')}
            </Text>
          </>
        )}
      </Screen>

      <BottomSheet
        visible={open && current !== null}
        onClose={() => setOpen(false)}
        title={current ? names.exerciseEn(current.exerciseSlug) : t('schedule.loadTitle')}
        headerRight={<GlassButton symbol="xmark" size={36} accessibilityLabel={t('schedule.done')} onPress={() => setOpen(false)} />}>
        {current ? (
          <LoadSheetBody
            exercise={current}
            index={shown}
            count={exercises.length}
            lastKg={last[current.exerciseSlug] ?? null}
            local={names.exerciseLocal(current.exerciseSlug)}
            enName={names.exerciseEn(current.exerciseSlug)}
            text={text}
            onChange={update}
            onMove={(delta) => {
              change(moveItem(exercises, shown, delta));
              setShown((i) => Math.min(exercises.length - 1, Math.max(0, i + delta)));
            }}
            onRemove={() => {
              change(exercises.filter((_, i) => i !== shown));
              setOpen(false);
            }}
            onDone={() => setOpen(false)}
          />
        ) : null}
      </BottomSheet>
      <PastWorkoutSheet
        visible={pastOpen}
        split={split}
        workouts={past.data ?? []}
        sets={training.sets}
        loading={past.isLoading || training.isLoading}
        onPick={(list) => void copyPast(list)}
        onClose={() => setPastOpen(false)}
      />
    </>
  );
}

const styles = StyleSheet.create({
  pad: { paddingHorizontal: spacing.xs },
  card: { gap: spacing.sm },
});
