/**
 * Database rows → one `coach.WeekFact` per day. The weekly tasks (PRG-07), the weekly meeting (HLT-07)
 * and the first week (ONB-06) all count from these days. Pure – tested in `__tests__/facts.test.ts`.
 */
import { coach, health, nutrition, time } from '@aurafit/core';

import { targetsOn } from '@/features/today/summary';

export interface MealFactRow {
  local_date: string;
  meal_slot: string;
  meal_items: readonly { kcal: number | null; protein_g: number | null; fiber_g: number | null }[];
}

/** `health_samples` of the types in `FACT_SAMPLE_TYPES`. */
export interface SampleFactRow {
  local_date: string;
  type: string;
  value: number;
  start_at: string | null;
  source: string;
  created_at: string;
  metadata: unknown;
}

export interface TargetFactRow {
  effective_from: string;
  kcal: number;
  protein_g: number;
}

export const FACT_SAMPLE_TYPES = ['sleep_session', 'water', 'feeling', 'cardio_session'] as const;

export interface FactSources {
  meals: readonly MealFactRow[];
  samples: readonly SampleFactRow[];
  /** Also from before the range: the water target follows the last weigh-in. */
  weighIns: readonly health.WeighIn[];
  /** Local date of every completed workout. */
  workouts: readonly string[];
  /** Newest first. */
  targets: readonly TargetFactRow[];
  isTrainingDay: (day: string) => boolean;
  timeZone: string;
}

const SLOTS: readonly coach.MealSlotCode[] = ['breakfast', 'lunch', 'dinner', 'snack'];

function byDate<T extends { local_date: string }>(rows: readonly T[]): Map<string, T[]> {
  const out = new Map<string, T[]>();
  for (const row of rows) {
    const day = out.get(row.local_date);
    if (day) day.push(row);
    else out.set(row.local_date, [row]);
  }
  return out;
}

/** The night of that morning: device data wins over a manual entry, then the newest row (as `useSleepFor`). */
function pickSleep(samples: readonly SampleFactRow[]): SampleFactRow | null {
  const rank = (s: SampleFactRow) => health.sourceRank('sleep_session', s.source as health.HealthSource);
  return [...samples].sort((a, b) => rank(a) - rank(b) || b.created_at.localeCompare(a.created_at))[0] ?? null;
}

function longestWalk(samples: readonly SampleFactRow[]): number {
  return samples.reduce((max, s) => {
    const session = health.cardioSessionFromSample({ ...s, source: s.source as health.HealthSource });
    return session.activity === 'walk' ? Math.max(max, session.durationMin) : max;
  }, 0);
}

/** One fact per day of `from` … `to` (both inclusive); a day without rows is a day without a log. */
export function buildWeekFacts(from: string, to: string, src: FactSources): coach.WeekFact[] {
  const meals = byDate(src.meals);
  const samples = byDate(src.samples);
  const weights = health.dailyWeights(src.weighIns);
  const workouts = new Map<string, number>();
  for (const day of src.workouts) workouts.set(day, (workouts.get(day) ?? 0) + 1);

  return time.datesBetween(from, to).map((date): coach.WeekFact => {
    const eaten = (meals.get(date) ?? []).filter((m) => m.meal_items.length > 0);
    const items = eaten.flatMap((m) => m.meal_items);
    const fiber = items.flatMap((i) => (i.fiber_g === null ? [] : [Number(i.fiber_g)]));

    const day = samples.get(date) ?? [];
    const of = (type: (typeof FACT_SAMPLE_TYPES)[number]) => day.filter((s) => s.type === type);
    const sleep = pickSleep(of('sleep_session'));
    const feeling = of('feeling').sort((a, b) => b.created_at.localeCompare(a.created_at))[0];

    const target = targetsOn(src.targets, date);
    const lastWeight = weights.filter((w) => w.date <= date).at(-1);
    return {
      date,
      kcal: items.length > 0 ? items.reduce((s, i) => s + Number(i.kcal ?? 0), 0) : null,
      proteinG: items.reduce((s, i) => s + Number(i.protein_g ?? 0), 0),
      fiberG: fiber.length > 0 ? fiber.reduce((a, b) => a + b, 0) : null,
      slots: SLOTS.filter((s) => eaten.some((m) => m.meal_slot === s)),
      waterMl: of('water').reduce((s, w) => s + Number(w.value), 0),
      waterTargetMl: lastWeight
        ? health.waterTargetMl({ weightKg: lastWeight.weightKg, isTrainingDay: src.isTrainingDay(date) })
        : null,
      sleepMin: sleep ? Number(sleep.value) : null,
      bedMin: sleep?.start_at ? time.localMinutesOfDay(new Date(sleep.start_at), src.timeZone) : null,
      weightKg: lastWeight?.date === date ? lastWeight.weightKg : null,
      feeling: feeling ? Number(feeling.value) : null,
      workouts: workouts.get(date) ?? 0,
      walkMin: longestWalk(of('cardio_session')),
      targetKcal: target?.kcal ?? null,
      proteinTargetG: target?.protein_g ?? null,
      fiberTargetG: target ? nutrition.fiberTargetG(target.kcal) : null,
    };
  });
}

/** Days `from` … `to` of a longer run of facts. */
export function factsBetween(facts: readonly coach.WeekFact[], from: string, to: string): coach.WeekFact[] {
  return facts.filter((f) => f.date >= from && f.date <= to);
}

/** Known bedtimes, for the bedtime task (`coach.bedtimeGoal` takes them as stored). */
export function bedtimesOf(facts: readonly coach.WeekFact[]): number[] {
  return facts.flatMap((f) => (f.bedMin === null ? [] : [f.bedMin]));
}
