/**
 * Data for the load ruler of the set screen (UI-04, board 31b): which loads get a tick and which set
 * is "last time". The loads themselves come from `workout.achievableLoads` (WRK-18 real gym steps).
 */
import { workout } from '@aurafit/core';

import type { HistoryEntry } from './api';

/** Lightest top of the ruler, so a beginner still sees room to grow. */
const MIN_RULER_TOP_KG = 60;

/**
 * Loads that exist in this gym for the exercise, from the lightest up to well past the current load
 * and the personal best (×2 / ×1.5). Empty for bodyweight.
 */
export function rulerLoads(spec: workout.LoadSpec, currentKg: number | null, bestKg?: number | null): number[] {
  const top = Math.max(MIN_RULER_TOP_KG, (currentKg ?? 0) * 2, (bestKg ?? 0) * 1.5);
  return workout.achievableLoads(spec, top);
}

/**
 * Same set number in the newest earlier session of this exercise (else that session's heaviest set),
 * skipping the session in progress. Null without history or without a load.
 */
export function lastTimeSet(
  entries: readonly HistoryEntry[] | undefined,
  currentSessionId: string,
  setIndex: number
): { loadKg: number; reps: number | null } | null {
  const entry = entries?.find((e) => e.sessionId !== currentSessionId && e.sets.some((s) => (s.loadKg ?? 0) > 0));
  if (!entry) return null;
  const same = entry.sets[setIndex];
  const pick =
    same && (same.loadKg ?? 0) > 0
      ? same
      : entry.sets.reduce((a, b) => ((b.loadKg ?? 0) > (a.loadKg ?? 0) ? b : a));
  return pick.loadKg != null && pick.loadKg > 0 ? { loadKg: pick.loadKg, reps: pick.reps } : null;
}
