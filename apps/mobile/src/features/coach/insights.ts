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
  /** Free day of the day as the server would resolve it (`resolveFreeDayFor`). */
  freeDay: coach.FreeDayKind;
  facts: coach.DayFacts;
}

export interface ProvisionalScore {
  /** `null` = no score yet: nothing was eaten, or there is no target to compare with. */
  total: number | null;
  result: coach.DayResult;
  /** Full core result (pillars, sub-criteria, penalty) for the "how is this computed" screen. */
  score: coach.DailyScoreResult;
  /** Exact input given to `coach.computeDailyScore`. */
  input: coach.DailyScoreInput;
}

/**
 * Display-only estimate of today's score so far (COA-01). The real score is computed and
 * stored by the server (close-day at 03:00) – this is never written anywhere.
 */
export function provisionalScore({ strictness, freeDay, facts }: ProvisionalScoreInput): ProvisionalScore {
  const input: coach.DailyScoreInput = { ...coach.dayScoreData(facts), strictness, freeDay };
  const score = coach.computeDailyScore(input);
  return { total: score.result === 'incomplete' ? null : score.total, result: score.result, score, input };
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
