import { workout } from '@aurafit/core';
import { router, useLocalSearchParams, type Href } from 'expo-router';
import { useEffect, useMemo, useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { lastLoadBySlug, todayLocal, useActiveProgram, useCanSync, useSaveSchedule, useTrainingSets } from '@/features/workout/api';
import { useCatalogNames } from '@/features/workout/catalog';
import { useDayLabels } from '@/features/workout/calendar/useDayLabels';
import { EmptyCard, ErrorCard, PreviewNote, PushedHeader } from '@/features/workout/components/common';
import { PlanExerciseList, usePlanExerciseText } from '@/features/workout/components/PlanExerciseList';
import { programWeek } from '@/features/workout/plan';
import { moveItem, slotOfSession, slotTargets, useScheduleDraft } from '@/features/workout/schedule';
import { displaySessionName, splitTag } from '@/features/workout/split';
import {
  BottomSheet,
  Button,
  Card,
  GlassButton,
  Screen,
  SkeletonCard,
  Stepper,
  Text,
  haptics,
  spacing,
} from '@/ui';

const MAX_REPS = 50;
const MAX_LOAD = 500;

/**
 * Sửa buổi trong lịch tập (WRK-30, screens L2 + L3): the day's exercises with sets × reps and
 * load. A row opens the load sheet (sets, reps, load, rest, order, remove); "Thêm bài" opens the
 * library in pick mode (L4). Saving changes this weekday / rotation slot from this week on.
 */
export default function ScheduleDayScreen() {
  const { session: sessionId } = useLocalSearchParams<{ session?: string }>();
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
  const slotKey = slot?.key ?? null;
  const base = slot?.session ?? null;
  useEffect(() => {
    const s = useScheduleDraft.getState();
    if (slotKey && base && (s.slotKey !== slotKey || !s.dirty)) start(slotKey, base.exercises);
  }, [slotKey, base, start]);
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

  const onSave = async () => {
    if (!p || !slot) return;
    try {
      await save.mutateAsync({
        sessions: targets.map((s) => ({ id: s.id, isDeload: s.isDeload })),
        exercises: exercises.map((e, i) => ({ ...e, sortOrder: i + 1 })),
      });
      haptics.success();
      router.back();
    } catch {
      haptics.error();
    }
  };

  const rotation = p?.scheduleMode === 'rotation';
  const title = base ? displaySessionName(base.name) : t('schedule.title');
  const dayName = slot?.dayOfWeek ? weekdayLong(`2024-01-0${slot.dayOfWeek}`) : null;
  const tag = base && p ? t(`calendar.tag.${splitTag(base, p.split)}`) : null;
  const minutes = workout.estimateSessionMinutes(exercises);

  return (
    <>
      <Screen title={title}>
        <PushedHeader />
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

            <Card style={styles.card}>
              <Text variant="footnote" weight="600" color="secondary">
                {t('schedule.exercises')}
              </Text>
              {exercises.length === 0 ? (
                <Text variant="subheadline" color="secondary">
                  {t('schedule.empty')}
                </Text>
              ) : (
                <PlanExerciseList exercises={exercises} onPress={openSheet} />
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
              {t('schedule.applyNote', { count: targets.length, week: programWeek(p.startedOn, today, p.totalWeeks) })}
            </Text>
            {save.isError ? (
              <Text variant="footnote" color="destructive" style={styles.pad}>
                {t('schedule.saveError')}
              </Text>
            ) : null}
            <Button
              title={t('schedule.save')}
              loading={save.isPending}
              disabled={!canSync || !draft.dirty || exercises.length === 0}
              onPress={() => void onSave()}
            />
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
    </>
  );
}

/** Mức tạ (L3): sets, reps, load, rest, order and remove for one exercise of the day. */
function LoadSheetBody({
  exercise: e,
  index,
  count,
  lastKg,
  local,
  enName,
  text,
  onChange,
  onMove,
  onRemove,
  onDone,
}: {
  exercise: workout.PlannedExercise;
  index: number;
  count: number;
  lastKg: number | null;
  local: string | null;
  enName: string;
  text: ReturnType<typeof usePlanExerciseText>;
  onChange: (patch: Partial<workout.PlannedExercise>) => void;
  onMove: (delta: number) => void;
  onRemove: () => void;
  onDone: () => void;
}) {
  const { t, f } = text;
  const ex = workout.getExercise(e.exerciseSlug);
  const loadable = !!ex && ex.equipment !== 'bodyweight' && ex.loadStepKg !== null;
  const step = ex?.loadStepKg ?? 2.5;
  const kg = (v: number) => t('schedule.kg', { value: f.num(v, 1) });
  const name = enName;
  const row = (label: string, control: React.ReactNode) => (
    <View style={styles.row}>
      <Text variant="body" style={styles.flex}>
        {label}
      </Text>
      {control}
    </View>
  );
  const stepper = (label: string, value: number, min: number, max: number, by: number, set: (v: number) => void, format?: (v: number) => string) => (
    <Stepper
      value={value}
      onChange={set}
      min={min}
      max={max}
      step={by}
      format={format ?? ((v) => String(v))}
      accessibilityLabel={label}
      decrementLabel={t('schedule.decrease', { label })}
      incrementLabel={t('schedule.increase', { label })}
    />
  );
  return (
    <View style={styles.sheet}>
      {local ? (
        <Text variant="subheadline" color="secondary">
          {local}
        </Text>
      ) : null}

      {row(t('schedule.sets'), stepper(t('schedule.sets'), e.sets, 1, 10, 1, (v) => onChange({ sets: v })))}
      {row(
        t('schedule.repMin'),
        stepper(t('schedule.repMin'), e.repMin, 1, e.repMax, 1, (v) => onChange({ repMin: v }))
      )}
      {row(
        t('schedule.repMax'),
        stepper(t('schedule.repMax'), e.repMax, e.repMin, MAX_REPS, 1, (v) => onChange({ repMax: v }))
      )}

      {loadable ? (
        e.targetLoadKg === null ? (
          <View style={styles.block}>
            {row(
              t('schedule.load'),
              <Button
                title={t('schedule.setLoad')}
                variant="gray"
                size="medium"
                onPress={() => onChange({ targetLoadKg: lastKg ?? step * 8 })}
              />
            )}
            <Text variant="footnote" color="secondary">
              {t('schedule.loadHint')}
            </Text>
          </View>
        ) : (
          <View style={styles.block}>
            {row(
              t('schedule.load'),
              stepper(t('schedule.load'), e.targetLoadKg, 0, MAX_LOAD, step, (v) => onChange({ targetLoadKg: v }), kg)
            )}
            <View style={styles.between}>
              <Text variant="footnote" color="secondary">
                {lastKg !== null ? t('schedule.lastTime', { value: kg(lastKg) }) : ''}
              </Text>
              <Button title={t('schedule.clearLoad')} variant="plain" size="small" onPress={() => onChange({ targetLoadKg: null })} />
            </View>
          </View>
        )
      ) : (
        row(t('schedule.load'), <Text variant="body" color="secondary">{t('schedule.bodyweight')}</Text>)
      )}

      {row(
        t('schedule.rest'),
        stepper(t('schedule.rest'), e.restSec, 0, 600, 15, (v) => onChange({ restSec: v }), (v) => `${Math.floor(v / 60)}:${String(v % 60).padStart(2, '0')}`)
      )}

      <View style={styles.actions}>
        <Button
          title=""
          symbol="chevron.up"
          variant="gray"
          size="medium"
          disabled={index === 0}
          accessibilityLabel={t('schedule.moveUp', { name })}
          onPress={() => onMove(-1)}
        />
        <Button
          title=""
          symbol="chevron.down"
          variant="gray"
          size="medium"
          disabled={index >= count - 1}
          accessibilityLabel={t('schedule.moveDown', { name })}
          onPress={() => onMove(1)}
        />
        <View style={styles.flex} />
        <Button
          title={t('schedule.removeShort')}
          symbol="trash"
          variant="gray"
          size="medium"
          destructive
          accessibilityLabel={t('schedule.remove', { name })}
          onPress={onRemove}
        />
      </View>
      <Button title={t('schedule.done')} onPress={onDone} />
    </View>
  );
}

const styles = StyleSheet.create({
  pad: { paddingHorizontal: spacing.xs },
  card: { gap: spacing.sm },
  sheet: { gap: spacing.md, paddingBottom: spacing.lg },
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, minHeight: 44 },
  flex: { flex: 1 },
  block: { gap: spacing.xs },
  between: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  actions: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
});
