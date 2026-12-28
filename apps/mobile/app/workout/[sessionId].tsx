import { workout } from '@aurafit/core';
import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, StyleSheet, View } from 'react-native';

import { UndoToast } from '@/features/nutrition/components/UndoToast';
import { useUndoToast } from '@/features/nutrition/undo';
import { usePersonalBests } from '@/features/workout/api';
import { useCatalogNames } from '@/features/workout/catalog';
import { EmptyCard, PreviewNote, PushedHeader } from '@/features/workout/components/common';
import { ExerciseMedia, ExerciseThumb } from '@/features/workout/components/ExerciseMedia';
import { MuscleThumb } from '@/features/workout/components/MuscleThumb';
import { hasExerciseMedia } from '@/features/workout/exerciseMedia';
import { RestTimerCard } from '@/features/workout/components/RestTimerCard';
import { formatClock } from '@/features/workout/format';
import { useElapsed } from '@/features/workout/restTimer';
import { addSet, exerciseBest, removeLastSet, swapExercise, type DraftExercise } from '@/features/workout/sessionLogic';
import { canMoveExercise, movePendingExercise } from '@/features/workout/sessionOrder';
import { withExerciseBack, withSetBack, withoutExercise } from '@/features/workout/sessionUndo';
import { useWorkoutStore } from '@/features/workout/store';
import { useWorkoutFormat } from '@/features/workout/useFormat';
import { useKeepScreenAwake } from '@/features/workout/useKeepScreenAwake';
import { useSetActions } from '@/features/workout/useWorkoutActions';
import { useGoBack } from '@/lib/useGoBack';
import {
  Button,
  Card,
  DragList,
  FadeIn,
  GlassButton,
  MIN_TOUCH,
  ProgressBar,
  Screen,
  SymbolIcon,
  Text,
  dialog,
  haptics,
  spacing,
  useTheme,
} from '@/ui';

/**
 * Buổi tập (WRK-34, screen 6b – PO 19/12): the whole session as one list instead of one exercise with
 * arrows. Progress on top (exercises and sets done), then every exercise as a card: name, scheme or
 * the sets done, and "2/3". The current exercise is open with its sets (tick to log, tap to log in
 * detail), the load suggestion, the PR line and "Thêm set / Xoá set cuối / Đổi bài / Bỏ bài"; a
 * finished exercise moves the open card to the next one. Sets, auto loads (WRK-05), PR / 1RM
 * (WRK-07) and the rest timer (WRK-16) are unchanged.
 * Board 6c (PO 21/12): every exercise shows its form picture; the open card shows it large (188 pt)
 * with the video when one is licensed; every exercise without a logged set carries a ⋮⋮ grip to
 * reorder them, the open one included (this session only, `sessionOrder.ts`).
 */
export default function WorkoutSessionScreen() {
  const { sessionId } = useLocalSearchParams<{ sessionId: string }>();
  const goBack = useGoBack();
  const { t } = useTranslation(['workout', 'common']);
  const active = useWorkoutStore((s) => (s.active?.id === sessionId ? s.active : null));
  const ended = useWorkoutStore((s) => !!sessionId && s.finished.some((f) => f.id === sessionId));
  useKeepScreenAwake(active != null);
  const setCurrent = useWorkoutStore((s) => s.setCurrent);
  const elapsed = useElapsed(active?.startedAt);
  const actions = useSetActions();
  const names = useCatalogNames();
  const index = active ? Math.min(active.currentIndex, Math.max(0, active.exercises.length - 1)) : 0;
  const restIndex = useWorkoutStore((s) => s.rest?.exerciseIndex ?? null);
  const reorder = useWorkoutStore((s) => s.reorder);
  // The current exercise is open unless its card was tapped closed (by key: reordering moves indexes).
  const [closed, setClosed] = useState<string | null>(null);
  // A row is held: the page must not scroll under the drag.
  const [dragging, setDragging] = useState(false);
  // The undo bar belongs to this session: it goes away with the screen.
  const undoId = useRef<number | null>(null);
  const offerUndo = (message: string, onUndo: () => void) => {
    undoId.current = useUndoToast.getState().show({ message, onUndo });
  };
  useEffect(
    () => () => {
      if (undoId.current !== null) useUndoToast.getState().dismiss(undoId.current);
    },
    [],
  );

  if (!active) {
    // A saved session (e.g. browser back after "Lưu buổi tập") points to its summary.
    return (
      <Screen title={t(ended ? 'workout:session.ended' : 'workout:session.notFound')}>
        <PushedHeader />
        <EmptyCard
          symbol="figure.strengthtraining.traditional"
          body={t(ended ? 'workout:session.ended' : 'workout:session.notFound')}>
          {ended ? (
            <Button
              title={t('workout:session.viewSummary')}
              variant="gray"
              onPress={() => router.replace({ pathname: '/workout/summary/[sessionId]', params: { sessionId } })}
            />
          ) : (
            <Button title={t('common:actions.back')} variant="gray" onPress={goBack} />
          )}
        </EmptyCard>
      </Screen>
    );
  }

  const list = active.exercises;
  const setsTotal = list.reduce((n, e) => n + e.sets.length, 0);
  const setsDone = list.reduce((n, e) => n + e.sets.filter((s) => s.done).length, 0);
  const exercisesDone = list.filter((e) => e.sets.length > 0 && e.sets.every((s) => s.done)).length;
  const progressText = t('workout:session.progress', { done: exercisesDone, total: list.length, setsDone, setsTotal });
  const movable = list.filter((_, i) => canMoveExercise(list, i)).length > 1;

  // Screen 65: review the session (sets left, PRs, RPE…) before saving it there.
  const openSummary = () => {
    haptics.light();
    router.push({ pathname: '/workout/summary/[sessionId]', params: { sessionId: active.id } });
  };

  const toggle = (i: number) => {
    haptics.selection();
    const key = list[i]?.key ?? null;
    if (i === index) setClosed(closed === key ? null : key);
    else {
      setCurrent(i);
      setClosed(null);
    }
  };

  return (
    <>
      <Screen
        title={active.title}
        eyebrow={t('workout:session.training', { time: formatClock(elapsed) })}
        scrollProps={{ scrollEnabled: !dragging }}>
        <PushedHeader
          headerRight={() => (
            <GlassButton
              symbol="plus"
              accessibilityLabel={t('workout:session.addExercise')}
              onPress={() => router.push({ pathname: '/exercises', params: { pick: '1' } })}
            />
          )}
        />
        {active.local ? <PreviewNote /> : null}
        {actions.syncError ? (
          <Text variant="footnote" color="destructive">
            {t('workout:session.saveError')}
          </Text>
        ) : null}

        {list.length > 0 ? (
          <View style={styles.progress}>
            <ProgressBar progress={setsTotal ? setsDone / setsTotal : 0} height={6} accessibilityLabel={progressText} />
            <Text variant="footnote" color="secondary" style={styles.num}>
              {progressText}
            </Text>
          </View>
        ) : null}

        <RestTimerCard />

        {list.length === 0 ? (
          <EmptyCard symbol="dumbbell" body={t('workout:session.empty')} />
        ) : (
          <View style={styles.listWrap}>
            <DragList
              data={list}
              keyExtractor={(ex) => ex.key}
              style={styles.list}
              onReorder={(from, to) => {
                const next = movePendingExercise(list, from, to, index, restIndex);
                if (!next) return;
                // All cards closed: the exercise now first in line stays closed too.
                if (closed !== null && closed === list[index]?.key) setClosed(next.exercises[next.currentIndex]?.key ?? null);
                reorder(next);
              }}
              onDragStateChange={setDragging}
              handleLabel={(ex) => t('workout:session.dragA11y', { name: names.exerciseEn(ex.slug) })}
              moveUpLabel={t('workout:session.moveUp')}
              moveDownLabel={t('workout:session.moveDown')}
              renderItem={({ item: ex, index: i, handle }) => (
                <ExerciseCard
                  ex={ex}
                  index={i}
                  open={i === index && closed !== ex.key}
                  onToggle={() => toggle(i)}
                  onRemoved={offerUndo}
                  grip={movable && canMoveExercise(list, i) ? handle : null}
                />
              )}
            />
            {movable ? (
              <Text variant="footnote" color="tertiary" style={styles.hint}>
                {t('workout:session.reorderHint')}
              </Text>
            ) : null}
          </View>
        )}

        <Button title={t('workout:session.finish')} symbol="flag.checkered" onPress={openSummary} />
      </Screen>
      <UndoToast />
    </>
  );
}

/** Shows the undo bar after a set or an exercise was removed. */
type OfferUndo = (message: string, onUndo: () => void) => void;

function ExerciseCard({
  ex,
  index,
  open,
  onToggle,
  onRemoved,
  grip,
}: {
  ex: DraftExercise;
  index: number;
  open: boolean;
  onToggle: () => void;
  onRemoved: OfferUndo;
  /** ⋮⋮ reorder grip (exercises not started yet), null otherwise. */
  grip: ReactNode;
}) {
  const { t } = useTranslation(['workout', 'common']);
  const { colors } = useTheme();
  const names = useCatalogNames();
  const fmt = useWorkoutFormat();
  const done = ex.sets.filter((s) => s.done).length;
  const complete = ex.sets.length > 0 && done === ex.sets.length;
  const title = names.exerciseEn(ex.slug);
  const local = names.exerciseLocal(ex.slug);
  const scheme = t('workout:session.schemeShort', { sets: ex.sets.length, min: ex.repMin, max: ex.repMax });
  const doneSets = ex.sets.filter((s) => s.done).map((s) => `${fmt.kg(s.loadKg)} × ${s.reps}`);
  // Open: the full scheme with rest (the body has no second line for it); closed: short scheme or the sets done.
  const openScheme = t('workout:session.scheme', { sets: ex.sets.length, min: ex.repMin, max: ex.repMax, rest: formatClock(ex.restSec) });
  const sub = open ? [local, openScheme].filter(Boolean).join(' · ') : complete ? doneSets.join(', ') : [local, scheme].filter(Boolean).join(' · ');
  const status = `${done}/${ex.sets.length}`;
  return (
    <View
      style={[
        styles.card,
        { backgroundColor: colors.surface, borderColor: open ? colors.tint : 'transparent' },
      ]}>
      <View style={styles.headRow}>
        {grip}
        <Pressable
          accessibilityRole="button"
          accessibilityState={{ expanded: open }}
          accessibilityLabel={`${title}, ${sub}, ${t('workout:session.setsDone', { status })}`}
          onPress={onToggle}
          style={[styles.head, grip ? styles.headWithGrip : null]}>
          <ExerciseFormThumb slug={ex.slug} dim={complete} />
          <View style={styles.texts}>
            <Text variant="headline" color={complete ? 'secondary' : 'label'} numberOfLines={1}>
              {title}
            </Text>
            <Text variant="footnote" color="secondary" numberOfLines={open ? 2 : 1}>
              {sub}
            </Text>
          </View>
          <View style={styles.status}>
            {complete ? <SymbolIcon name="checkmark.circle.fill" size={18} color="tint" /> : null}
            <Text variant="subheadline" color={complete ? 'tint' : 'secondary'} style={styles.num}>
              {status}
            </Text>
            <SymbolIcon name={open ? 'chevron.up' : 'chevron.down'} size={13} color={colors.tertiaryLabel} />
          </View>
        </Pressable>
      </View>
      {open ? <ExerciseBody ex={ex} index={index} onRemoved={onRemoved} /> : null}
    </View>
  );
}

/** The open exercise: sets, load suggestion, PR line and the exercise actions (same as before WRK-34). */
function ExerciseBody({ ex, index, onRemoved }: { ex: DraftExercise; index: number; onRemoved: OfferUndo }) {
  const { t } = useTranslation(['workout', 'common']);
  const { colors } = useTheme();
  const names = useCatalogNames();
  const fmt = useWorkoutFormat();
  const active = useWorkoutStore((s) => s.active);
  const updateExercise = useWorkoutStore((s) => s.updateExercise);
  const reorder = useWorkoutStore((s) => s.reorder);
  const actions = useSetActions();
  const bests = usePersonalBests(ex.slug);
  const best = exerciseBest(ex, bests.data ?? {});

  const openSet = (setIndex: number) =>
    router.push({ pathname: '/workout/set', params: { exercise: String(index), set: String(setIndex) } });

  // Both act at once and can be taken back. The undo looks the exercise up by key: the list may have
  // been reordered since.
  const removeSet = () => {
    const last = ex.sets[ex.sets.length - 1];
    if (!last) return;
    haptics.light();
    updateExercise(index, removeLastSet);
    onRemoved(t('workout:session.removedSet', { n: ex.sets.length }), () => {
      const now = useWorkoutStore.getState();
      const at = now.active?.exercises.findIndex((e) => e.key === ex.key) ?? -1;
      if (at >= 0) now.updateExercise(at, (e) => withSetBack(e, last));
    });
  };
  const removeExercise = () => {
    const before = useWorkoutStore.getState();
    if (!before.active) return;
    haptics.light();
    reorder(withoutExercise(before.active.exercises, index, before.rest?.exerciseIndex ?? null));
    onRemoved(t('workout:session.removedExercise', { name: names.exerciseEn(ex.slug) }), () => {
      const now = useWorkoutStore.getState();
      const back = now.active ? withExerciseBack(now.active.exercises, ex, index, now.rest?.exerciseIndex ?? null) : null;
      if (back) now.reorder(back);
    });
  };

  const swapOptions = async () => {
    const candidates = workout.findSimilarExercises(ex.mainSlug, { limit: 4, excludeSlugs: [ex.slug] });
    const slugs = [...new Set([ex.backupSlug, ex.slug !== ex.mainSlug ? ex.mainSlug : null, ...candidates.map((c) => c.slug)])]
      .filter((s): s is string => !!s && s !== ex.slug)
      .slice(0, 5);
    const slug = await dialog.choose({
      presentation: 'alert',
      title: t('workout:session.swapTitle'),
      options: slugs.map((s) => ({ label: names.exerciseEn(s), detail: names.exerciseLocal(s) ?? undefined, value: s })),
      cancelLabel: t('common:actions.cancel'),
    });
    if (slug) updateExercise(index, (e) => swapExercise(e, slug, active?.inventory));
  };

  return (
    <View style={styles.body}>
      <ExerciseFormPicture slug={ex.slug} name={names.exerciseEn(ex.slug)} />
      <View style={[styles.sets, { backgroundColor: colors.surfaceNested }]}>
        {ex.sets.map((s, i) => {
          const label = t('workout:session.toggleSet', {
            n: i + 1,
            kg: fmt.kg(s.loadKg),
            reps: s.done ? s.reps : `${ex.repMin}–${ex.repMax}`,
          });
          return (
            <View
              key={i}
              style={[styles.setRow, i > 0 ? { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.separator } : null]}>
              <Pressable
                accessibilityRole="button"
                accessibilityHint={t('workout:session.logDetail')}
                onPress={() => openSet(i)}
                style={styles.setMain}>
                <Text variant="metric" color="secondary" style={{ width: 28 }}>
                  {i + 1}
                </Text>
                <Text variant="body" color={s.done ? 'label' : 'secondary'} style={{ flex: 1 }}>
                  {fmt.kg(s.loadKg)} × {s.done ? s.reps : `${ex.repMin}–${ex.repMax}`}
                  {s.done && s.rir !== null ? ` · RIR ${s.rir}` : ''}
                </Text>
              </Pressable>
              <Pressable
                accessibilityRole="checkbox"
                accessibilityLabel={label}
                accessibilityState={{ checked: s.done }}
                hitSlop={8}
                onPress={() => (s.done ? actions.undo(index, i) : actions.complete(index, i, {}))}
                style={[
                  styles.check,
                  s.done ? { backgroundColor: colors.tint } : { borderWidth: 2, borderColor: colors.separatorStrong },
                ]}>
                {s.done ? <SymbolIcon name="checkmark" size={16} color="onTint" weight="bold" /> : null}
              </Pressable>
            </View>
          );
        })}
      </View>

      {ex.note ? (
        <Card level="nested" padding={12}>
          <Text variant="footnote" color="tint">
            {t(`workout:session.suggestion.${ex.note.kind}`, { n: ex.note.setNo, kg: fmt.kg(ex.note.kg) })}
          </Text>
        </Card>
      ) : null}

      {best ? (
        <View className="flex-row items-center" style={{ gap: spacing.sm }}>
          <SymbolIcon name="trophy.fill" size={16} color={colors.streak} />
          <Text variant="footnote" color="secondary" style={{ flex: 1 }}>
            {best.oneRmKg
              ? t('workout:session.pr', { kg: fmt.kg(best.loadKg), reps: best.reps, oneRm: fmt.kg(best.oneRmKg) })
              : `${fmt.kg(best.loadKg)} × ${best.reps}`}
          </Text>
          {best.newRecords.length > 0 ? (
            // Shows once the earlier bests have loaded (or a set beats them): fade in, don't pop.
            <FadeIn>
              <Text variant="footnote" weight="700" color="tint">
                {t('workout:session.newPr')}
              </Text>
            </FadeIn>
          ) : null}
        </View>
      ) : null}

      <View className="flex-row flex-wrap" style={{ gap: spacing.sm }}>
        <Button
          title={t('workout:session.logDetail')}
          variant="tinted"
          size="small"
          onPress={() => openSet(Math.max(0, ex.sets.findIndex((s) => !s.done)))}
        />
        <Button title={t('workout:session.addSet')} symbol="plus" variant="gray" size="small" onPress={() => updateExercise(index, addSet)} />
        <Button
          title={t('workout:session.removeSet')}
          symbol="minus"
          variant="gray"
          size="small"
          disabled={ex.sets.length <= 1 || !!ex.sets[ex.sets.length - 1]?.done}
          onPress={removeSet}
        />
        <Button
          title={t('workout:session.swap')}
          symbol="arrow.triangle.2.circlepath"
          variant="gray"
          size="small"
          onPress={() => void swapOptions()}
        />
        <Button
          title={t('workout:session.removeExercise')}
          symbol="trash"
          variant="plain"
          size="small"
          destructive
          disabled={ex.sets.some((s) => s.done)}
          onPress={removeExercise}
        />
      </View>
    </View>
  );
}

/** Small form picture at the head of a card (the target muscles when no picture is licensed). */
function ExerciseFormThumb({ slug, dim }: { slug: string; dim: boolean }) {
  const { colors } = useTheme();
  const ex = workout.getExercise(slug);
  return (
    <View style={[styles.thumb, { backgroundColor: colors.surfaceNested, opacity: dim ? 0.55 : 1 }]}>
      {hasExerciseMedia(slug) ? (
        <ExerciseThumb slug={slug} size={48} />
      ) : ex ? (
        <MuscleThumb primary={[ex.primaryMuscle]} secondary={ex.secondaryMuscles} height={44} />
      ) : null}
    </View>
  );
}

/** The open card's large form picture (188 pt) with the video when licensed; the main muscles on it. */
function ExerciseFormPicture({ slug, name }: { slug: string; name: string }) {
  const { t } = useTranslation('workout');
  const { colors } = useTheme();
  const names = useCatalogNames();
  if (!hasExerciseMedia(slug)) return null;
  const ex = workout.getExercise(slug);
  const muscles = ex ? [ex.primaryMuscle, ...ex.secondaryMuscles].slice(0, 3).map((m) => names.muscle(m)) : [];
  return (
    <View>
      <ExerciseMedia slug={slug} height={PICTURE_HEIGHT} accessibilityLabel={t('session.formA11y', { name })} />
      {muscles.length > 0 ? (
        <View pointerEvents="none" style={[styles.muscles, { backgroundColor: colors.surface }]}>
          <Text variant="caption" color="secondary" numberOfLines={1}>
            {muscles.join(' · ')}
          </Text>
        </View>
      ) : null}
    </View>
  );
}

/** Board 6c: the open card's picture. */
const PICTURE_HEIGHT = 188;

const styles = StyleSheet.create({
  progress: { gap: spacing.xs },
  num: { fontVariant: ['tabular-nums'] },
  listWrap: { gap: spacing.sm },
  list: { gap: spacing.sm },
  hint: { paddingHorizontal: spacing.xs },
  headRow: { flexDirection: 'row', alignItems: 'stretch' },
  headWithGrip: { paddingLeft: spacing.xxs },
  thumb: { width: 48, height: 52, borderRadius: 12, alignItems: 'center', justifyContent: 'center', overflow: 'hidden' },
  muscles: {
    position: 'absolute',
    left: spacing.sm,
    top: PICTURE_HEIGHT - spacing.sm - 22,
    maxWidth: '70%',
    height: 22,
    borderRadius: 11,
    paddingHorizontal: spacing.sm,
    justifyContent: 'center',
    opacity: 0.92,
  },
  card: { borderRadius: 22, borderWidth: 1.5, overflow: 'hidden' },
  head: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: spacing.md, paddingHorizontal: spacing.lg, minHeight: MIN_TOUCH + 20, paddingVertical: spacing.sm },
  texts: { flex: 1, minWidth: 0, gap: 2 },
  status: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  body: { gap: spacing.md, paddingHorizontal: spacing.md, paddingBottom: spacing.md },
  sets: { borderRadius: 18, overflow: 'hidden' },
  setRow: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: spacing.lg, minHeight: MIN_TOUCH + 8 },
  setMain: { flex: 1, flexDirection: 'row', alignItems: 'center', minHeight: MIN_TOUCH + 8 },
  check: { width: 30, height: 30, borderRadius: 15, alignItems: 'center', justifyContent: 'center' },
});
