/**
 * Session actions shared by the Train tab, the session and set screens: start, log / unlog a set
 * (WRK-04/05/14), finish → server, rest timer (WRK-16). Preview mode keeps everything local.
 */
import type { workout } from '@aurafit/core';
import { router } from 'expo-router';
import { useRef, useState } from 'react';

import { haptics } from '@/ui';

import {
  useCanSync,
  useDeleteSetLog,
  useFinishWorkoutSession,
  trackSetUpload,
  useLogSet,
  useStartWorkoutSession,
  type GymProfile,
} from './api';
import { leaveSession } from './leaveSession';
import { moveSetTimes, type ReviewWindows } from './pastLog';
import { skipRest, startRest } from './restTimer';
import {
  attachLogId,
  completeSet,
  draftFromPlanned,
  nextOpenSet,
  toSetLogs,
  uncompleteSet,
  type DraftSet,
} from './sessionLogic';
import type { SessionEnd } from './sessionReconcile';
import { useWorkoutStore } from './store';
import { withReviewWindow } from './summary';
import { sfx } from '@/lib/sfx';

export interface StartInput {
  title: string;
  exercises: readonly workout.PlannedExercise[];
  profile: GymProfile;
  plannedSessionId: string | null;
  programId: string | null;
  rotationIndex: number | null;
  rotationCount: number | null;
  readiness: number | null;
  lastLoadBySlug?: Readonly<Record<string, number>>;
  /** `exercises` is the 20-minute version: it is easy enough, "lighter" is not applied on top. */
  short?: boolean;
}

export function useStartWorkout() {
  const canSync = useCanSync();
  const start = useStartWorkoutSession();
  const [error, setError] = useState(false);
  const lighter = useWorkoutStore((s) => s.lighter);

  const run = async (input: StartInput) => {
    setError(false);
    haptics.light();
    sfx.preload('tick', 'undo', 'chime', 'fanfare');
    const easier = lighter && !input.short;
    const exercises = draftFromPlanned(input.exercises, {
      inventory: input.profile.inventory,
      setDelta: easier ? -1 : 0,
      lastLoadBySlug: input.lastLoadBySlug,
    });
    let id = `local-${Date.now().toString(36)}`;
    let local = true;
    if (canSync) {
      try {
        id = await start.mutateAsync({
          plannedSessionId: input.plannedSessionId,
          equipmentProfileId: input.profile.id,
          readiness: input.readiness,
          readinessApplied: easier,
        });
        local = false;
      } catch {
        haptics.error();
        setError(true);
        return;
      }
    }
    useWorkoutStore.getState().begin({
      id,
      local,
      title: input.title,
      startedAt: new Date().toISOString(),
      programId: input.programId,
      plannedSessionId: input.plannedSessionId,
      rotationIndex: input.rotationIndex,
      rotationCount: input.rotationCount,
      profileKind: input.profile.kind,
      inventory: input.profile.inventory,
      exercises,
      currentIndex: 0,
    });
    router.push({ pathname: '/workout/[sessionId]', params: { sessionId: id } });
  };

  return { start: run, isPending: start.isPending, error };
}

export function useSetActions() {
  const logSet = useLogSet();
  const deleteSet = useDeleteSetLog();
  const [syncError, setSyncError] = useState(false);

  /** Complete a set: autoregulate the next sets, sync, start the rest timer. */
  const complete = (exerciseIndex: number, setIndex: number, data: Partial<DraftSet>, restSec?: number) => {
    const state = useWorkoutStore.getState();
    const active = state.active;
    const ex = active?.exercises[exerciseIndex];
    if (!active || !ex) return null;
    const result = completeSet(ex, setIndex, data, active.inventory);
    state.updateExercise(exerciseIndex, () => result.exercise);
    haptics.success();
    sfx.play('tick');
    const done = result.exercise.sets[setIndex]!;
    if (active.local) {
      state.pushLocalHistory(toSetLogs({ ...result.exercise, sets: [done] }, active.id).map((s) => ({ ...s, setNo: setIndex + 1 })));
    } else {
      const completedAt = done.completedAt ?? new Date().toISOString();
      const { key } = result.exercise;
      // The promise, not `mutate` callbacks: those are dropped when the card or the set screen closes
      // (the last set of an exercise), and the set then never learned the id of its saved row.
      const upload = logSet
        .mutateAsync({
          sessionId: active.id,
          slug: result.exercise.slug,
          setNo: setIndex + 1,
          loadKg: done.loadKg,
          reps: done.reps,
          rir: done.rir,
          completedAt,
          addedLoadKg: done.addedLoadKg,
          side: done.side,
          bands: done.bands,
        })
        .then(
          (logId) => {
            setSyncError(false);
            const current = useWorkoutStore.getState();
            // The session may be over by now: its saved sets stay.
            if (current.active?.id !== active.id) return;
            const next = attachLogId(current.active.exercises, key, completedAt, logId);
            if (next) current.setExercises(() => next);
            else deleteSet.mutate(logId);
          },
          () => setSyncError(true)
        );
      trackSetUpload(upload);
    }
    // Rest leads to the next open set of this exercise, else the next exercise.
    const nextSet = nextOpenSet(result.exercise);
    const exercises = useWorkoutStore.getState().active?.exercises ?? [];
    const nextExercise = nextSet >= 0 ? exerciseIndex : exercises.findIndex((e, i) => i > exerciseIndex && nextOpenSet(e) >= 0);
    if (nextExercise >= 0) {
      void startRest(restSec ?? result.exercise.restSec, {
        exerciseIndex: nextExercise,
        setIndex: nextSet >= 0 ? nextSet : Math.max(0, nextOpenSet(exercises[nextExercise]!)),
      });
      if (nextSet < 0) useWorkoutStore.getState().setCurrent(nextExercise);
    } else {
      void skipRest();
    }
    return result.suggestion;
  };

  const undo = (exerciseIndex: number, setIndex: number) => {
    const state = useWorkoutStore.getState();
    const active = state.active;
    const ex = active?.exercises[exerciseIndex];
    const set = ex?.sets[setIndex];
    if (!active || !ex || !set) return;
    state.updateExercise(exerciseIndex, (e) => uncompleteSet(e, setIndex));
    haptics.light();
    sfx.play('undo');
    if (active.local) {
      state.removeLocalHistory((s) => s.sessionId === active.id && s.exerciseSlug === ex.slug && s.completedAt === set.completedAt);
    } else if (set.logId) {
      deleteSet.mutate(set.logId);
    }
  };

  return { complete, undo, syncError };
}

/**
 * Save (`completed`) or cancel the running session – called from the workout summary (screen 65).
 * A saved session is kept on the device for its summary (`finished`); then back to the Train tab.
 * `review`: the start and end the user saw there (WRK-46); sets outside them move to the nearest end.
 * When the server had ended it already, that result stays (WRK-26).
 * Resolves `false` when the server could not be updated (the session stays open).
 */
export function useFinishWorkout() {
  const finish = useFinishWorkoutSession();
  const [error, setError] = useState(false);
  // A second try sends the same end time: if only the answer got lost, the server's row is recognised.
  const tried = useRef<{ id: string; endedAt: string } | null>(null);
  const run = async (status: 'completed' | 'cancelled', review?: ReviewWindows): Promise<boolean> => {
    const active = useWorkoutStore.getState().active;
    if (!active) return false;
    setError(false);
    const again = tried.current?.id === active.id ? tried.current.endedAt : null;
    const endedAt = review?.window.endedAt ?? again ?? new Date().toISOString();
    tried.current = { id: active.id, endedAt };
    let end: SessionEnd = { status, endedAt, by: 'device' };
    if (!active.local) {
      try {
        end = await finish.mutateAsync({ status, endedAt, review });
      } catch {
        haptics.error();
        setError(true);
        return false;
      }
    }
    void skipRest();
    if (end.status === 'completed' && end.by !== 'server') {
      haptics.heavy();
      sfx.play('fanfare');
    }
    const ran = useWorkoutStore.getState().active ?? active;
    const corrected = review && end.status === 'completed' && end.by !== 'server';
    if (corrected && ran.local) moveLocalSets(ran.id, review);
    leaveSession(corrected ? withReviewWindow(ran, review.base, review.window) : ran, end);
    router.dismissTo('/train');
    return true;
  };
  return { finish: run, isPending: finish.isPending, error };
}

/** Preview mode: the sets kept on this device follow the corrected times, like the server's do. */
function moveLocalSets(sessionId: string, { base, window }: ReviewWindows): void {
  useWorkoutStore.setState((s) => {
    const own = s.localHistory.filter((set) => set.sessionId === sessionId);
    const moved = moveSetTimes(
      own.map((set) => set.completedAt),
      base,
      window
    );
    const at = new Map(own.map((set, i) => [set, moved[i]!]));
    return { localHistory: s.localHistory.map((set) => (at.has(set) ? { ...set, completedAt: at.get(set)! } : set)) };
  });
}
