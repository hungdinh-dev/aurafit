import type { workout } from '@aurafit/core';
import { useMemo } from 'react';

import { useWorkoutStore } from '../store';
import { shortVersion, type ShortVersion } from './shortVersion';

export interface ShortChoice {
  on: boolean;
  version: ShortVersion;
  /** Null while a workout runs: it stays as it was started. */
  onToggle: (() => void) | null;
}

/**
 * Today's session as it will be trained: all of it, or its 20-minute version when that was chosen for
 * today, here or in the morning check-in (HLT-02). `choice` is null when there is nothing to choose.
 */
export function useShortToday(today: string, exercises: workout.PlannedExercise[], { open, running }: {
  /** There is a session today and it is not done yet. */
  open: boolean;
  running: boolean;
}) {
  const isChosen = useWorkoutStore((s) => s.shortDate === today);
  const setShort = useWorkoutStore((s) => s.setShort);
  const version = useMemo(() => (open ? shortVersion(exercises) : null), [open, exercises]);
  const on = isChosen && version !== null;
  const choice: ShortChoice | null =
    version !== null && (on || !running) ? { on, version, onToggle: running ? null : () => setShort(today, !on) } : null;
  return { on, exercises: on ? version.exercises : exercises, choice };
}
