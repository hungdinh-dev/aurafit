/** Test fixtures shared by coach tests (not exported from the module index). */
import type { DayScoreData } from './dailyScore';
import type { DayRecord, ScoreCriteria } from './types';
import type { WeekFact } from './weekFacts';

export function perfectDay(opts: { workout?: boolean } = {}): DayScoreData {
  return {
    nutrition: { loggedFullDay: true, kcalIn: 2000, kcalTarget: 2000, kcalFloor: 1500, proteinG: 140, proteinTargetG: 140, sugarG: 30, sugarLimitG: 50 },
    sleep: { sleepMin: 480, targetMin: 480, wakeTimeMin: 390, wakeTargetMin: 390, bedtimeMin: 23 * 60 },
    workout: { scheduledSessions: opts.workout ? 1 : 0, completedSessions: opts.workout ? 1 : 0 },
    water: { ml: 2500, targetMl: 2500 },
    tasks: { scheduled: 2, completed: 2 },
    weight: { weighInDue: false, weighed: false },
  };
}

/** Food was logged, but too little and off target; a short night too. Fails at every strictness level. */
export function failedDay(): DayScoreData {
  const day = perfectDay();
  return {
    ...day,
    nutrition: { ...day.nutrition!, loggedFullDay: false, kcalIn: 900, proteinG: 40, sugarG: 80 },
    sleep: { ...day.sleep!, sleepMin: 240 },
  };
}

/** Nothing logged at all on a day without a workout. */
export function emptyDay(): DayScoreData {
  return {
    nutrition: null,
    sleep: null,
    workout: { scheduledSessions: 0, completedSessions: 0 },
    water: null,
    tasks: { scheduled: 0, completed: 0 },
    weight: { weighInDue: false, weighed: false },
  };
}

export function criteria(overrides: Partial<ScoreCriteria> = {}): ScoreCriteria {
  return {
    loggedFullDay: true,
    kcalInRange: true,
    proteinMet: true,
    sugarMet: true,
    belowFloor: false,
    sleepMet: true,
    wakeOnTime: true,
    bedtimeOk: true,
    waterMet: true,
    workoutsScheduled: 0,
    workoutsCompleted: 0,
    tasksScheduled: 2,
    tasksCompleted: 2,
    weighed: null,
    ...overrides,
  };
}

export function record(localDate: string, overrides: Partial<ScoreCriteria> = {}, extra: Partial<DayRecord> = {}): DayRecord {
  return {
    localDate,
    total: 100,
    result: 'excellent',
    freeDay: 'none',
    shieldUsed: false,
    criteria: criteria(overrides),
    strengthTrendPct: null,
    bodyProgressScore: null,
    ...extra,
  };
}

/** A day with nothing logged; its targets are known. */
export function emptyFact(date: string, overrides: Partial<WeekFact> = {}): WeekFact {
  return {
    date,
    kcal: null,
    proteinG: 0,
    fiberG: null,
    slots: [],
    waterMl: 0,
    waterTargetMl: 2500,
    sleepMin: null,
    bedMin: null,
    weightKg: null,
    feeling: null,
    workouts: 0,
    walkMin: 0,
    targetKcal: 2000,
    proteinTargetG: 140,
    fiberTargetG: 28,
    ...overrides,
  };
}

/** A day on which everything was logged and done. */
export function fullFact(date: string, overrides: Partial<WeekFact> = {}): WeekFact {
  return emptyFact(date, {
    kcal: 2000,
    proteinG: 140,
    fiberG: 28,
    slots: ['breakfast', 'lunch', 'dinner'],
    waterMl: 2500,
    sleepMin: 450,
    bedMin: 23 * 60,
    weightKg: 70,
    feeling: 4,
    workouts: 1,
    walkMin: 30,
    ...overrides,
  });
}
