/**
 * Daily movement target (Today and Train cards): the pure pieces around
 * `nutrition.dailyMoveTarget` – the walk setting kept on the device, which days count as
 * training days, and the day's step count. No React, no I/O – tested in `__tests__/move.test.ts`.
 */
import { health, nutrition, time } from '@aurafit/core';

import type { SurveyTraining } from './energyRows';

type LocalDate = time.LocalDate;

export type WalkSetting = { speedKmh: number; inclinePct: number };

/** Speeds the walking equation covers in 0.5 km/h steps (ACSM 3–7.5 km/h, a treadmill's walk range). */
export const WALK_SPEED = { min: 3, max: 6.5, step: 0.5 } as const;
/** Incline in 1 % steps up to 15 % (most treadmills); higher is rare and hard on the calves. */
export const WALK_INCLINE = { min: 0, max: 15, step: 1 } as const;

export const WALK_STORAGE_KEY = 'aurafit.move.walk';

const clampStep = (v: number, r: { min: number; max: number; step: number }): number =>
  Math.min(r.max, Math.max(r.min, Math.round(v / r.step) * r.step));

/** Stored JSON → walk setting; anything invalid falls back to 5 km/h at 10 %. */
export function parseWalkSetting(raw: string | null): WalkSetting {
  const fallback: WalkSetting = { ...nutrition.MOVE_WALK_DEFAULT };
  if (!raw) return fallback;
  try {
    const p = JSON.parse(raw) as Partial<Record<keyof WalkSetting, unknown>> | null;
    if (!p || typeof p !== 'object') return fallback;
    const speed = typeof p.speedKmh === 'number' && Number.isFinite(p.speedKmh) ? clampStep(p.speedKmh, WALK_SPEED) : fallback.speedKmh;
    const incline =
      typeof p.inclinePct === 'number' && Number.isFinite(p.inclinePct) ? clampStep(p.inclinePct, WALK_INCLINE) : fallback.inclinePct;
    return { speedKmh: speed, inclinePct: incline };
  } catch {
    return fallback;
  }
}

/** Walk setting → JSON for the device store (values snapped to the steppers' steps). */
export function serializeWalkSetting(w: WalkSetting): string {
  return JSON.stringify({ speedKmh: clampStep(w.speedKmh, WALK_SPEED), inclinePct: clampStep(w.inclinePct, WALK_INCLINE) });
}

/**
 * Is `day` a weights day? An explicit answer (the Train tab knows today's planned session) wins;
 * else a weights session was logged that day, or the survey's training days hold its weekday and
 * "gym" was picked.
 */
export function isTrainingDay(input: {
  day: LocalDate;
  explicit?: boolean | null;
  gymLogged: boolean;
  survey: SurveyTraining | null;
}): boolean {
  if (input.explicit != null) return input.explicit;
  if (input.gymLogged) return true;
  const s = input.survey;
  return !!s && s.kinds.includes('gym') && s.days.includes(time.isoWeekday(input.day));
}

/**
 * Steps of a day: the preferred source's raw samples summed when there are any (today is not
 * closed yet), else the closed day's `daily_summaries.steps`, else `null` (not tracked).
 */
export function stepsOfDay(summarySteps: number | null | undefined, samples: readonly health.HealthSample[]): number | null {
  const own = samples.filter((s) => s.type === 'steps');
  if (own.length > 0) {
    let sum = 0;
    for (const s of health.selectPreferredSamples(own)) {
      const v = Number(s.value);
      if (Number.isFinite(v) && v >= 0) sum += v;
    }
    return Math.round(sum);
  }
  return summarySteps != null && Number.isFinite(summarySteps) && summarySteps >= 0 ? Math.round(summarySteps) : null;
}

/**
 * A day's logged / recorded sessions split for the Today "Vận động" card: weights (finished
 * workout sessions, or a device workout of activity 'gym') and cardio (everything else).
 * Net kcal, rounded; sessions without a finite estimate count as 0.
 */
export function moveKcalBySource(
  sessions: readonly { source: 'cardio' | 'gym' | 'device'; activity: string; netKcal: number }[],
): { gymKcal: number; cardioKcal: number } {
  let gym = 0;
  let cardio = 0;
  for (const s of sessions) {
    const k = Number.isFinite(s.netKcal) && s.netKcal > 0 ? s.netKcal : 0;
    if (s.source === 'gym' || s.activity === 'gym') gym += k;
    else cardio += k;
  }
  return { gymKcal: Math.round(gym), cardioKcal: Math.round(cardio) };
}

/** Walk minutes (rounded up to 5) that burn `kcal` at `kcalPerMin`; 0 when nothing is left. */
export function walkMinutesFor(kcal: number, kcalPerMin: number): number {
  if (!(kcal > 0) || !(kcalPerMin > 0)) return 0;
  return Math.ceil(kcal / kcalPerMin / 5) * 5;
}
