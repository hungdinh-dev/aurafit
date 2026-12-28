/**
 * "Đổi bài" of a saved workout (first part of WRK-39): the sets logged under one exercise move to
 * another one, load and reps unchanged. The library hands its pick back through `useSwapPick`.
 */
import { workout } from '@aurafit/core';
import { create } from 'zustand';

import type { FinishedSession } from './store';

export type SwapProblem = 'same' | 'inSession' | 'measure';

/** Why `to` cannot take the sets of `from`, or null when it can. */
export function swapProblem(from: string, to: string, inSession: readonly string[]): SwapProblem | null {
  if (from === to) return 'same';
  // Both exercises count their sets from 1: merging them would hide sets in "last time" and plans.
  if (inSession.includes(to)) return 'inSession';
  if (workout.getExercise(from)?.measure !== workout.getExercise(to)?.measure) return 'measure';
  return null;
}

/** The copy of a finished session kept on this device, with the sets moved to `to`. */
export function swapInFinished(session: FinishedSession, from: string, to: string): FinishedSession {
  return {
    ...session,
    exercises: session.exercises.map((e) =>
      e.slug === from ? { ...e, slug: to, sets: e.sets.map((s) => ({ ...s, exerciseSlug: to })) } : e
    ),
  };
}

/** Sets per exercise, to see whether the device copy still matches the server. */
export function setsKey(sets: readonly workout.SetLog[]): string {
  const count = new Map<string, number>();
  for (const s of sets) count.set(s.exerciseSlug, (count.get(s.exerciseSlug) ?? 0) + 1);
  return [...count]
    .map(([slug, n]) => `${slug}:${n}`)
    .sort()
    .join('|');
}

interface SwapPick {
  /** Session and exercise the library was opened for. */
  target: { sessionId: string; from: string } | null;
  to: string | null;
  open: (sessionId: string, from: string) => void;
  choose: (to: string) => void;
  clear: () => void;
}

export const useSwapPick = create<SwapPick>()((set) => ({
  target: null,
  to: null,
  open: (sessionId, from) => set({ target: { sessionId, from }, to: null }),
  choose: (to) => set((s) => (s.target ? { to } : s)),
  clear: () => set({ target: null, to: null }),
}));
