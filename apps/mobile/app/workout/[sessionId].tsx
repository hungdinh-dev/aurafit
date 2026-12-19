import { workout } from '@aurafit/core';
import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, StyleSheet, View } from 'react-native';

import { usePersonalBests } from '@/features/workout/api';
import { useCatalogNames } from '@/features/workout/catalog';
import { EmptyCard, PreviewNote, PushedHeader } from '@/features/workout/components/common';
import { RestTimerCard } from '@/features/workout/components/RestTimerCard';
import { formatClock } from '@/features/workout/format';
import { useElapsed } from '@/features/workout/restTimer';
import { addSet, exerciseBest, removeLastSet, swapExercise, type DraftExercise } from '@/features/workout/sessionLogic';
import { useWorkoutStore } from '@/features/workout/store';
import { useWorkoutFormat } from '@/features/workout/useFormat';
import { useKeepScreenAwake } from '@/features/workout/useKeepScreenAwake';
import { useSetActions } from '@/features/workout/useWorkoutActions';
import {
  Button,
  Card,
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
 */
export default function WorkoutSessionScreen() {
  const { sessionId } = useLocalSearchParams<{ sessionId: string }>();
  const { t } = useTranslation(['workout', 'common']);
  const active = useWorkoutStore((s) => (s.active?.id === sessionId ? s.active : null));
  const ended = useWorkoutStore((s) => !!sessionId && s.finished.some((f) => f.id === sessionId));
  useKeepScreenAwake(active != null);
  const setCurrent = useWorkoutStore((s) => s.setCurrent);
  const elapsed = useElapsed(active?.startedAt);
  const actions = useSetActions();
  const index = active ? Math.min(active.currentIndex, Math.max(0, active.exercises.length - 1)) : 0;
  // The current exercise is open unless its card was tapped closed.
  const [closed, setClosed] = useState<number | null>(null);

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
            <Button title={t('common:actions.back')} variant="gray" onPress={() => router.back()} />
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

  // Screen 65: review the session (sets left, PRs, RPE…) before saving it there.
  const openSummary = () => {
    haptics.light();
    router.push({ pathname: '/workout/summary/[sessionId]', params: { sessionId: active.id } });
  };

  const toggle = (i: number) => {
    haptics.selection();
    if (i === index) setClosed(closed === i ? null : i);
    else {
      setCurrent(i);
      setClosed(null);
    }
  };

  return (
    <Screen title={active.title} eyebrow={t('workout:session.training', { time: formatClock(elapsed) })}>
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
        <View style={styles.list}>
          {list.map((ex, i) => (
            <ExerciseCard
              key={ex.key}
              ex={ex}
              index={i}
              open={i === index && closed !== i}
              onToggle={() => toggle(i)}
            />
          ))}
        </View>
      )}

      <Button title={t('workout:session.finish')} symbol="flag.checkered" onPress={openSummary} />
    </Screen>
  );
}

function ExerciseCard({ ex, index, open, onToggle }: { ex: DraftExercise; index: number; open: boolean; onToggle: () => void }) {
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
      <Pressable
        accessibilityRole="button"
        accessibilityState={{ expanded: open }}
        accessibilityLabel={`${title}, ${sub}, ${t('workout:session.setsDone', { status })}`}
        onPress={onToggle}
        style={styles.head}>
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
      {open ? <ExerciseBody ex={ex} index={index} /> : null}
    </View>
  );
}

/** The open exercise: sets, load suggestion, PR line and the exercise actions (same as before WRK-34). */
function ExerciseBody({ ex, index }: { ex: DraftExercise; index: number }) {
  const { t } = useTranslation(['workout', 'common']);
  const { colors } = useTheme();
  const names = useCatalogNames();
  const fmt = useWorkoutFormat();
  const active = useWorkoutStore((s) => s.active);
  const updateExercise = useWorkoutStore((s) => s.updateExercise);
  const setExercises = useWorkoutStore((s) => s.setExercises);
  const setCurrent = useWorkoutStore((s) => s.setCurrent);
  const actions = useSetActions();
  const bests = usePersonalBests(ex.slug);
  const best = exerciseBest(ex, bests.data ?? {});

  const openSet = (setIndex: number) =>
    router.push({ pathname: '/workout/set', params: { exercise: String(index), set: String(setIndex) } });

  const swapOptions = async () => {
    const candidates = workout.findBackupExercises(ex.mainSlug, { limit: 4, excludeSlugs: [ex.slug] });
    const slugs = [...new Set([ex.backupSlug, ex.slug !== ex.mainSlug ? ex.mainSlug : null, ...candidates.map((c) => c.slug)])]
      .filter((s): s is string => !!s && s !== ex.slug)
      .slice(0, 5);
    const slug = await dialog.choose({
      presentation: 'alert',
      title: t('workout:session.swapTitle'),
      options: slugs.map((s) => ({ label: names.exercise(s), value: s })),
      cancelLabel: t('common:actions.cancel'),
    });
    if (slug) updateExercise(index, (e) => swapExercise(e, slug, active?.inventory));
  };

  return (
    <View style={styles.body}>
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
          onPress={() => updateExercise(index, removeLastSet)}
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
          onPress={() => {
            setExercises((l) => l.filter((_, i) => i !== index));
            setCurrent(Math.max(0, index - 1));
          }}
        />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  progress: { gap: spacing.xs },
  num: { fontVariant: ['tabular-nums'] },
  list: { gap: spacing.sm },
  card: { borderRadius: 22, borderWidth: 1.5, overflow: 'hidden' },
  head: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, paddingHorizontal: spacing.lg, minHeight: MIN_TOUCH + 20, paddingVertical: spacing.sm },
  texts: { flex: 1, minWidth: 0, gap: 2 },
  status: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  body: { gap: spacing.md, paddingHorizontal: spacing.md, paddingBottom: spacing.md },
  sets: { borderRadius: 18, overflow: 'hidden' },
  setRow: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: spacing.lg, minHeight: MIN_TOUCH + 8 },
  setMain: { flex: 1, flexDirection: 'row', alignItems: 'center', minHeight: MIN_TOUCH + 8 },
  check: { width: 30, height: 30, borderRadius: 15, alignItems: 'center', justifyContent: 'center' },
});
