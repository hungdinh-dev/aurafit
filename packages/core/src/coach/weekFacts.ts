/**
 * PRG-07, HLT-07 – what is known about one day, for everything that works by the week: the weekly
 * tasks, the weekly meeting and its comparison. `null` = not logged, never zero.
 */
import type { LocalDate } from '../time';
import { PROTEIN_MET_RATIO } from './dailyScore';

export type MealSlotCode = 'breakfast' | 'lunch' | 'dinner' | 'snack';

export interface WeekFact {
  date: LocalDate;
  /** `null` = nothing logged (not zero). */
  kcal: number | null;
  proteinG: number;
  /** `null` = unknown for that day. */
  fiberG: number | null;
  /** Meals with food. */
  slots: readonly MealSlotCode[];
  waterMl: number;
  waterTargetMl: number | null;
  /** The night that ended this morning. */
  sleepMin: number | null;
  /** Bedtime of that night, minutes after midnight as stored: normalize it with `normalizeBedtime`. */
  bedMin: number | null;
  /** Weighed that day. */
  weightKg: number | null;
  /** 1–5. */
  feeling: number | null;
  /** Completed sessions. */
  workouts: number;
  /** Longest single walk that day. */
  walkMin: number;
  targetKcal: number | null;
  proteinTargetG: number | null;
  fiberTargetG: number | null;
}

/** Morning check-in: one of the three answers is enough. */
export function checkedIn(f: Pick<WeekFact, 'weightKg' | 'sleepMin' | 'feeling'>): boolean {
  return f.weightKg !== null || f.sleepMin !== null || f.feeling !== null;
}

/** Enough protein, by the rule of the daily score. */
export function proteinDone(f: Pick<WeekFact, 'proteinG' | 'proteinTargetG'>): boolean {
  return f.proteinTargetG !== null && f.proteinTargetG > 0 && f.proteinG >= PROTEIN_MET_RATIO * f.proteinTargetG;
}
