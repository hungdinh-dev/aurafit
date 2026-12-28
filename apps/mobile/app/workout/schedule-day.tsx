import { workout } from '@aurafit/core';
import { router, useLocalSearchParams, type Href } from 'expo-router';
import { useEffect, useMemo, useRef, useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { lastLoadBySlug, todayLocal, useActiveProgram, useCanSync, useSaveSchedule, useTrainingSets, type PlanSession } from '@/features/workout/api';
import { useCatalogNames } from '@/features/workout/catalog';
import { SessionTimeSheet } from '@/features/workout/calendar/components/SessionTimeSheet';
import type { SessionTimeTarget } from '@/features/workout/calendar/components/TimeSection';
import { useDayLabels } from '@/features/workout/calendar/useDayLabels';
import { EmptyCard, ErrorCard, PreviewNote, PushedHeader } from '@/features/workout/components/common';
import { LoadSheetBody } from '@/features/workout/components/LoadSheet';
import { OrderSaveSheet } from '@/features/workout/components/OrderSaveSheet';
import { usePlanExerciseText } from '@/features/workout/components/PlanExerciseList';
import { OrderChangedBanner, ScheduleExerciseRow, StartTimePill } from '@/features/workout/components/ScheduleDayParts';
import { programProgress } from '@/features/workout/plan';
import {
  movedCount,
  moveItem,
  previousIndexes,
  restoreOrder,
  rowKeys,
  sessionDate,
  slotOfSession,
  slotTargets,
  useScheduleDraft,
} from '@/features/workout/schedule';
import { SPLIT_NAME, displaySessionName, splitTag } from '@/features/workout/split';
import { useGoBack } from '@/lib/useGoBack';
import {
  BottomSheet,
  Button,
  Card,
  DragList,
  GlassButton,
  Screen,
  SkeletonCard,
  Text,
  haptics,
  spacing,
} from '@/ui';

/**
 * Sửa buổi trong lịch tập (WRK-30, screens L2 + L3 → WRK-34 L2b / L2c): the day's exercises with
 * their form picture, sets × reps and load, reordered by dragging the ⋮⋮ grip (↑1 / ↓1 tags and
 * "Hoàn tác" after a move). The start-time pill opens L1f2. A row opens the load sheet (sets, reps,
 * load, rest, order, remove); "Thêm bài" opens the library in pick mode (L4). "Lưu" opens L2c: the
 * new order and which sessions of this weekday / rotation slot get it. `?add=` opens the day with one
 * more exercise in the unsaved draft (hint of the weekly report, WRK-44).
 */
export default function ScheduleDayScreen() {
  const goBack = useGoBack();
  const { session: sessionId, add } = useLocalSearchParams<{ session?: string; add?: string }>();
  const labels = useDayLabels();
  const { t, weekdayLong } = labels;
  const names = useCatalogNames();
  const text = usePlanExerciseText();
  const canSync = useCanSync();
  const program = useActiveProgram();
  const training = useTrainingSets(28);
  const save = useSaveSchedule();
  const today = todayLocal();
  const p = program.data ?? null;
  const slot = useMemo(() => (p && sessionId ? slotOfSession(p, sessionId, today) : null), [p, sessionId, today]);
  const targets = useMemo(() => (p && slot ? slotTargets(p, slot, today) : []), [p, slot, today]);
  const last = useMemo(() => lastLoadBySlug(training.sets), [training.sets]);

  const draft = useScheduleDraft();
  const { start, clear } = draft;
  const added = useRef(false);
  const slotKey = slot?.key ?? null;
  const base = slot?.session ?? null;
  useEffect(() => {
    const s = useScheduleDraft.getState();
    if (slotKey && base && (s.slotKey !== slotKey || !s.dirty)) start(slotKey, base.exercises);
    // From a hint of the weekly report: the exercise is added to the draft once, "Lưu" still decides.
    if (slotKey && base && add && !added.current && workout.getExercise(add)) {
      added.current = true;
      if (!base.exercises.some((e) => e.exerciseSlug === add)) s.add(add);
    }
  }, [slotKey, base, start, add]);
  // Leaving the editor drops unsaved changes (the library picker keeps it mounted).
  useEffect(() => clear, [clear]);

  const exercises = draft.slotKey === slotKey ? draft.exercises : (base?.exercises ?? []);
  const [open, setOpen] = useState<number | null>(null);
  const [shown, setShown] = useState(0);
  const openSheet = (i: number) => {
    setShown(i);
    setOpen(i);
  };
  const current = exercises[shown] ?? null;
  const update = (patch: Partial<workout.PlannedExercise>) =>
    draft.set((l) => l.map((e, i) => (i === shown ? { ...e, ...patch } : e)));

  // Order since the last save: ↑1 / ↓1 tags, the banner and "Hoàn tác" (L2b).
  const baseSlugs = (base?.exercises ?? []).map((e) => e.exerciseSlug);
  const baseKeys = rowKeys(baseSlugs);
  const keys = rowKeys(exercises.map((e) => e.exerciseSlug));
  const prevIndex = previousIndexes(baseKeys, keys);
  const orderChanged = movedCount(baseKeys, keys) > 0;
  const undoOrder = () => {
    haptics.selection();
    draft.set((l) => restoreOrder(baseKeys, l, (e) => e.exerciseSlug));
  };
  const [dragging, setDragging] = useState(false);

  // Start time (L1f2) of the opened session, and the save sheet (L2c).
  const opened: PlanSession | null = (p && sessionId ? p.sessions.find((s) => s.id === sessionId) : null) ?? base;
  const [timeTarget, setTimeTarget] = useState<SessionTimeTarget | null>(null);
  const openTime = () => {
    if (p && opened) setTimeTarget({ sessionId: opened.id, date: sessionDate(p, opened) });
  };
  const [saving, setSaving] = useState(false);
  // Undo can bring the draft back to the saved plan: nothing to save then.
  const changed = draft.dirty && JSON.stringify(exercises) !== JSON.stringify(base?.exercises ?? []);
  const canSave = canSync && changed && exercises.length > 0;

  const onSave = async (sessions: readonly PlanSession[]) => {
    if (!p || !slot) return;
    try {
      await save.mutateAsync({
        sessions: sessions.map((s) => ({ id: s.id, isDeload: s.isDeload })),
        exercises: exercises.map((e, i) => ({ ...e, sortOrder: i + 1 })),
      });
      haptics.success();
      setSaving(false);
      goBack();
    } catch {
      haptics.error();
    }
  };

  const rotation = p?.scheduleMode === 'rotation';
  const title = base ? displaySessionName(base.name) : t('schedule.title');
  const dayName = slot?.dayOfWeek ? weekdayLong(`2024-01-0${slot.dayOfWeek}`) : null;
  const tag = base && p ? SPLIT_NAME[splitTag(base, p.split)] : null;
  const shortName = tag ?? title;
  const minutes = workout.estimateSessionMinutes(exercises);

  return (
    <>
      <Screen title={title} scrollProps={{ scrollEnabled: !dragging }}>
        <PushedHeader
          headerRight={
            p && slot && base
              ? () => (
                  <Button
                    title={t('schedule.order.save')}
                    variant="plain"
                    size="medium"
                    disabled={!canSave}
                    onPress={() => setSaving(true)}
                  />
                )
              : undefined
          }
        />
        {!canSync ? <PreviewNote text={t('schedule.preview')} /> : null}
        {program.isError ? <ErrorCard onRetry={() => void program.refetch()} /> : null}

        {program.isLoading ? (
          <SkeletonCard />
        ) : !p || !slot || !base ? (
          <EmptyCard symbol="calendar" body={t('schedule.notFound')}>
            <Button title={t('schedule.title')} variant="gray" size="medium" onPress={() => router.replace('/workout/schedule' as Href)} />
          </EmptyCard>
        ) : (
          <>
            <Text variant="subheadline" color="secondary" style={styles.pad}>
              {[rotation ? null : dayName, tag, t('schedule.dayMeta', { count: exercises.length, minutes })].filter(Boolean).join(' · ')}
            </Text>
            {opened ? (
              <View style={styles.timeRow}>
                <StartTimePill startTime={opened.startTime} minutes={minutes} onPress={openTime} />
              </View>
            ) : null}

            <Card style={styles.card}>
              <Text variant="footnote" weight="600" color="secondary">
                {exercises.length > 1 ? t('schedule.order.header') : t('schedule.exercises')}
              </Text>
              {orderChanged ? <OrderChangedBanner onUndo={undoOrder} /> : null}
              {exercises.length === 0 ? (
                <Text variant="subheadline" color="secondary">
                  {t('schedule.empty')}
                </Text>
              ) : (
                <DragList
                  data={exercises}
                  keyExtractor={(_, i) => keys[i] ?? String(i)}
                  onReorder={(from, to) => draft.set((l) => moveItem(l, from, to - from))}
                  handleLabel={(e) => t('schedule.order.handle', { name: names.exerciseEn(e.exerciseSlug) })}
                  moveUpLabel={t('schedule.order.moveUp')}
                  moveDownLabel={t('schedule.order.moveDown')}
                  onDragStateChange={setDragging}
                  renderItem={({ item, index, handle }) => {
                    const before = prevIndex[index];
                    return (
                      <ScheduleExerciseRow
                        exercise={item}
                        index={index}
                        handle={handle}
                        first={index === 0}
                        moved={before === null || before === undefined ? 0 : before - index}
                        onPress={() => openSheet(index)}
                      />
                    );
                  }}
                />
              )}
              <Button
                title={t('schedule.add')}
                symbol="plus"
                variant="tinted"
                size="medium"
                onPress={() => router.push('/exercises?pick=schedule' as Href)}
              />
            </Card>

            <Text variant="footnote" color="secondary" style={styles.pad}>
              {t('schedule.applyNote', { count: targets.length, week: Math.max(1, programProgress(p, today).week) })}
            </Text>
            {save.isError ? (
              <Text variant="footnote" color="destructive" style={styles.pad}>
                {t('schedule.saveError')}
              </Text>
            ) : null}
            <Button title={t('schedule.save')} loading={save.isPending} disabled={!canSave} onPress={() => setSaving(true)} />
          </>
        )}
      </Screen>

      <BottomSheet
        visible={open !== null}
        onClose={() => setOpen(null)}
        title={current ? names.exerciseEn(current.exerciseSlug) : t('schedule.loadTitle')}
        headerRight={<GlassButton symbol="xmark" size={36} accessibilityLabel={t('schedule.done')} onPress={() => setOpen(null)} />}>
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
              draft.set((l) => moveItem(l, shown, delta));
              setShown((i) => Math.min(exercises.length - 1, Math.max(0, i + delta)));
            }}
            onRemove={() => {
              draft.set((l) => l.filter((_, i) => i !== shown));
              setOpen(null);
            }}
            onDone={() => setOpen(null)}
          />
        ) : null}
      </BottomSheet>

      {p && slot && base ? (
        <OrderSaveSheet
          visible={saving}
          onClose={() => setSaving(false)}
          program={p}
          slot={slot}
          today={today}
          openedId={opened?.id ?? null}
          name={shortName}
          baseSlugs={baseSlugs}
          exercises={exercises}
          saving={save.isPending}
          error={save.isError}
          onSave={(sessions) => void onSave(sessions)}
        />
      ) : null}
      <SessionTimeSheet target={timeTarget} onClose={() => setTimeTarget(null)} showNext={false} />
    </>
  );
}

const styles = StyleSheet.create({
  pad: { paddingHorizontal: spacing.xs },
  card: { gap: spacing.sm },
  timeRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, paddingHorizontal: spacing.xs },
});
