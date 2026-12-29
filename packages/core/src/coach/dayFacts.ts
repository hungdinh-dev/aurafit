/**
 * COA-01 – the one place that turns what a day holds into score input. The app (score so far) and
 * the nightly `close-day` (final score) both use it, so the two always follow the same rules.
 */
import type { DayScoreData } from './dailyScore';

/** "Logged the full day" = at least two meals with food (our own rule, launch-plan metric). */
export const MIN_MEALS_FOR_FULL_DAY = 2;
/** The usual wake-up time is the average of up to this many earlier nights. */
export const USUAL_WAKE_NIGHTS = 7;

export interface DayFacts {
  /** Meals with at least one item; 0 = no food logged. */
  mealsLogged: number;
  kcalIn: number;
  proteinG: number;
  sugarG: number;
  /** Targets of that day; `null` = no plan yet, so food cannot be judged. */
  target: { kcal: number; proteinG: number; sugarG: number } | null;
  /** Safety floor (NUT-01). */
  kcalFloor: number | null;
  /** `null` = sleep not logged. */
  sleepMin: number | null;
  sleepTargetMin: number;
  /** Minutes after local midnight. */
  wakeTimeMin?: number | null;
  usualWakeMin?: number | null;
  bedtimeMin?: number | null;
  /** 0 = no water logged. */
  waterMl: number;
  /** `null` = weight unknown, so there is no target. */
  waterTargetMl: number | null;
  workouts: { scheduled: number; completed: number };
  tasks: { scheduled: number; completed: number };
  weighInDue: boolean;
  weighed: boolean;
}

export function dayScoreData(f: DayFacts): DayScoreData {
  return {
    nutrition:
      f.mealsLogged > 0 && f.target !== null
        ? {
            loggedFullDay: f.mealsLogged >= MIN_MEALS_FOR_FULL_DAY,
            kcalIn: f.kcalIn,
            kcalTarget: f.target.kcal,
            kcalFloor: f.kcalFloor,
            proteinG: f.proteinG,
            proteinTargetG: f.target.proteinG,
            sugarG: f.sugarG,
            sugarLimitG: f.target.sugarG,
          }
        : null,
    sleep:
      f.sleepMin === null
        ? null
        : {
            sleepMin: f.sleepMin,
            targetMin: f.sleepTargetMin,
            wakeTimeMin: f.wakeTimeMin ?? null,
            wakeTargetMin: f.usualWakeMin ?? null,
            bedtimeMin: f.bedtimeMin ?? null,
          },
    workout: { scheduledSessions: f.workouts.scheduled, completedSessions: f.workouts.completed },
    water: f.waterMl > 0 && f.waterTargetMl !== null && f.waterTargetMl > 0 ? { ml: f.waterMl, targetMl: f.waterTargetMl } : null,
    tasks: { scheduled: f.tasks.scheduled, completed: f.tasks.completed },
    weight: { weighInDue: f.weighInDue, weighed: f.weighed },
  };
}

/** Usual wake-up time from earlier nights (minutes after midnight, newest first), `null` without any. */
export function usualWakeMin(wakeTimes: readonly number[]): number | null {
  const recent = wakeTimes.slice(0, USUAL_WAKE_NIGHTS);
  return recent.length > 0 ? Math.round(recent.reduce((a, b) => a + b, 0) / recent.length) : null;
}

/**
 * At least three weigh-ins a week (lifestyle.md §2): one is due when the two days before were both
 * closed without a weight. `before` = what is known about the day before and the day before that.
 */
export function isWeighInDue(before: readonly [dayBefore: { weightKg: number | null } | null, twoBefore: { weightKg: number | null } | null]): boolean {
  return before.every((d) => d !== null && d.weightKg === null);
}
