import { coach, health, time } from '@aurafit/core';

export type Strictness = coach.Strictness;
export type CoachVoice = 'bestie' | 'coach' | 'drama';

export const VOICES: readonly CoachVoice[] = ['bestie', 'coach', 'drama'];
export const STRICTNESS_LEVELS: readonly Strictness[] = ['gentle', 'standard', 'hardcore'];

export function asVoice(value: string | null | undefined): CoachVoice {
  return value === 'coach' || value === 'drama' ? value : 'bestie';
}

export function asStrictness(value: string | null | undefined): Strictness {
  return value === 'gentle' || value === 'hardcore' ? value : 'standard';
}

const MOODS: readonly coach.Mood[] = ['radiant', 'sleepy', 'thirsty', 'hungry', 'fired_up', 'sad', 'neutral'];
export function asMood(value: string | null | undefined): coach.Mood {
  return (MOODS as readonly string[]).includes(value ?? '') ? (value as coach.Mood) : 'neutral';
}

const TIERS: readonly coach.AuraTier[] = ['gray', 'green', 'blue', 'purple', 'gold', 'red'];
export function asAuraTier(value: string | null | undefined): coach.AuraTier {
  return (TIERS as readonly string[]).includes(value ?? '') ? (value as coach.AuraTier) : 'gray';
}

/** Situations the coach comments on (i18n `coach:lines.<voice>.<situation>`). */
export type CoachSituation = coach.Mood | 'protein_low';

/** Grams of protein still missing above which the coach nudges in the afternoon. */
export const PROTEIN_NUDGE_G = 30;

/**
 * Picks the coach line for the Today card: a non-neutral mood wins; otherwise a protein nudge
 * after 15:00 when ≥ 30 g are still missing; else a neutral line.
 */
export function pickCoachLine(input: {
  mood: coach.Mood;
  proteinLeftG: number | null;
  localTimeMin: number;
}): { situation: CoachSituation; grams?: number } {
  if (input.mood !== 'neutral') return { situation: input.mood };
  if (input.proteinLeftG != null && input.proteinLeftG >= PROTEIN_NUDGE_G && input.localTimeMin >= 15 * 60) {
    return { situation: 'protein_low', grams: Math.round(input.proteinLeftG) };
  }
  return { situation: 'neutral' };
}

export interface ProvisionalScoreInput {
  strictness: Strictness;
  /** Legacy flag: a requested free day counted as a valid quota day. Ignored when `freeDay` is set. */
  isFreeDay: boolean;
  /** Free day of the day as the server would resolve it (`resolveFreeDayFor`). */
  freeDay?: coach.FreeDayKind;
  /** null when targets are unknown. */
  nutrition: {
    mealsLogged: number;
    kcalIn: number;
    kcalTarget: number;
    kcalFloor: number | null;
    proteinG: number;
    proteinTargetG: number;
    sugarG: number;
    sugarLimitG: number;
  } | null;
  sleepMin: number | null;
  sleepTargetMin: number;
  waterMl: number;
  waterTargetMl: number | null;
  tasks: { scheduled: number; completed: number };
  workout?: { scheduled: number; completed: number };
  weight?: { weighInDue: boolean; weighed: boolean };
}

/**
 * Meals that count as "logged the full day" – same rule as the server
 * (`MIN_MEALS_FOR_FULL_DAY` in supabase/functions/close-day/coach-adapter.ts).
 */
export const FULL_DAY_MEALS = 2;

export interface ProvisionalScore {
  total: number;
  result: coach.DayResult;
  toExcellent: number;
  /** Full core result (pillars, sub-criteria, penalty) for the "how is this computed" screen. */
  score: coach.DailyScoreResult;
  /** Exact input given to `coach.computeDailyScore`. */
  input: coach.DailyScoreInput;
}

/**
 * Display-only estimate of today's score so far (COA-01). The real score is computed and
 * stored by the server (close-day at 03:00) – this is never written anywhere.
 */
export function provisionalScore(input: ProvisionalScoreInput): ProvisionalScore {
  const n = input.nutrition;
  const scoreInput: coach.DailyScoreInput = {
    strictness: input.strictness,
    freeDay: input.freeDay ?? (input.isFreeDay ? 'quota' : 'none'),
    nutrition: n
      ? {
          loggedFullDay: n.mealsLogged >= FULL_DAY_MEALS,
          kcalIn: n.kcalIn,
          kcalTarget: n.kcalTarget,
          kcalFloor: n.kcalFloor,
          proteinG: n.proteinG,
          proteinTargetG: n.proteinTargetG,
          sugarG: n.sugarG,
          sugarLimitG: n.sugarLimitG,
        }
      : null,
    sleep: { sleepMin: input.sleepMin, targetMin: input.sleepTargetMin },
    workout: { scheduledSessions: input.workout?.scheduled ?? 0, completedSessions: input.workout?.completed ?? 0 },
    water: input.waterTargetMl ? { ml: input.waterMl, targetMl: input.waterTargetMl } : null,
    tasks: input.tasks,
    weight: input.weight ?? { weighInDue: false, weighed: false },
  };
  const result = coach.computeDailyScore(scoreInput);
  const excellent = coach.rulesFor(input.strictness).excellentThreshold;
  return {
    total: result.total,
    result: result.result,
    toExcellent: Math.max(0, excellent - result.total),
    score: result,
    input: scoreInput,
  };
}

/**
 * Free-day kind of `day` as close-day resolves it (`coach.resolveFreeDay`): the week's requests
 * are replayed in date order so quota days beyond the weekly allowance become `excess`.
 * `rows` = `free_days` of the Monday-based week up to `day`.
 */
export function resolveFreeDayFor(input: {
  day: string;
  rows: readonly { local_date: string; kind: string }[];
  allowance: number;
  shieldsAvailable: number;
}): coach.FreeDayResolution {
  const asRequest = (kind: string | undefined): coach.FreeDayRequest =>
    kind === 'quota' || kind === 'shield' ? kind : 'none';
  const before = input.rows
    .filter((r) => r.local_date < input.day)
    .sort((a, b) => a.local_date.localeCompare(b.local_date));
  let quotaUsed = 0;
  for (const r of before) {
    quotaUsed = coach.resolveFreeDay({
      request: asRequest(r.kind),
      quotaUsedBefore: quotaUsed,
      allowance: input.allowance,
      shieldsAvailable: 0,
    }).quotaUsed;
  }
  return coach.resolveFreeDay({
    request: asRequest(input.rows.find((r) => r.local_date === input.day)?.kind),
    quotaUsedBefore: quotaUsed,
    allowance: input.allowance,
    shieldsAvailable: input.shieldsAvailable,
  });
}

/** Age used for the sleep target when the profile has no birth date. */
export const DEFAULT_AGE_YEARS = 30;

/** Sleep target of the app (score + readiness): the low end of the recommended range for the age. */
export function sleepTargetFor(birthDate: string | null | undefined, day: string): number {
  return health.recommendedSleepRange(birthDate ? time.ageOn(birthDate, day) : DEFAULT_AGE_YEARS).minMin;
}

/**
 * Training pillar input as close-day counts it: weekday programs schedule the sessions placed on
 * this weekday; rotation programs have no fixed days, so a trained day counts as scheduled + done.
 */
export function trainingFor(input: {
  day: string;
  program: { scheduleMode: string; startedOn: string } | null;
  /** `pickTodaySession(...).isScheduledDay` for `day`. */
  isScheduledDay: boolean;
  sessions: readonly { localDate: string; status: string }[];
}): { scheduled: number; completed: number } {
  const completed = input.sessions.filter((s) => s.localDate === input.day && s.status === 'completed').length;
  const p = input.program;
  if (!p || p.startedOn > input.day) return { scheduled: 0, completed };
  if (p.scheduleMode === 'rotation') return { scheduled: completed, completed };
  return { scheduled: input.isScheduledDay ? 1 : 0, completed };
}

/**
 * Weigh-in due rule of close-day (≥ 3 weigh-ins a week): due when the two previous days both
 * have a daily summary without a weight. `summaries` = rows of day−2 … day−1.
 */
export function weighInDueOn(day: string, summaries: readonly { local_date: string; weight_kg: number | null }[]): boolean {
  const d1 = summaries.find((s) => s.local_date === time.addDays(day, -1));
  const d2 = summaries.find((s) => s.local_date === time.addDays(day, -2));
  return d1 !== undefined && d2 !== undefined && d1.weight_kg === null && d2.weight_kg === null;
}
