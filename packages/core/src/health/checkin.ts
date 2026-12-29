/**
 * HLT-02, HLT-04 – the morning check-in: weight, sleep and how the user feels, then one short reply.
 *
 * 7 h is the lower end of the recommended sleep for adults (National Sleep Foundation, Hirshkowitz et
 * al., Sleep Health 2015). The other limits and which reply comes first are our own rule. The reply is
 * no diagnosis.
 */
import { clockDiffMinutes, diffDays, MINUTES_PER_DAY, type LocalDate } from '../time';
import { MIN_WEIGH_INS } from './adaptiveTdee';
import { median } from './median';

export const SHORT_SLEEP_MIN = 360;
export const ENOUGH_SLEEP_MIN = 420;
/** On the scale 1–5: this or lower is tired. */
export const TIRED_FEELING = 2;
/** As fat this would be about 5,400 kcal too much, so within 3 days it is mostly water and food. */
export const WEIGHT_JUMP_KG = 0.7;
/** An older weigh-in says nothing about a jump. */
const JUMP_DAYS = 3;
export const RECENT_WEIGH_IN_DAYS = 14;

export type CheckinReplyCode = 'short_and_tired' | 'short_sleep' | 'weight_jump' | 'tired' | 'first' | 'good_sleep' | 'steady';
export type SleepGrade = 'enough' | 'slightly_short' | 'short';

export interface CheckinReply {
  code: CheckinReplyCode;
  /** Offer the short version of today's session (`workout.shortSession`): tired, whatever the reply is about. */
  offerShort: boolean;
  sleepGrade: SleepGrade | null;
  /** Against `previous`, to 0.1 kg. */
  weightDeltaKg: number | null;
  weightDaysAgo: number | null;
  /** Weigh-ins the calorie estimate still needs. */
  weighInsMissing: number;
}

export function checkinReply(input: {
  sleepMin: number | null;
  feeling: number | null;
  weightKg: number | null;
  /** The last weigh-in before `date`. */
  previous: { date: LocalDate; weightKg: number } | null;
  date: LocalDate;
  /** Weigh-in days in the last 14 days, today included. */
  recentWeighIns: number;
  /** A session is planned today and not done yet. */
  sessionToday: boolean;
}): CheckinReply {
  const { sleepMin, feeling, weightKg } = input;
  const before = input.previous && diffDays(input.previous.date, input.date) > 0 ? input.previous : null;
  const daysAgo = before && weightKg !== null ? diffDays(before.date, input.date) : null;
  // `|| 0`: a loss of a few grams would be shown as "-0".
  const deltaKg = before && weightKg !== null ? Math.round((weightKg - before.weightKg) * 10) / 10 || 0 : null;
  const tired = feeling !== null && feeling <= TIRED_FEELING;

  // First match wins.
  const code = ((): CheckinReplyCode => {
    if (sleepMin !== null && sleepMin < SHORT_SLEEP_MIN) return tired ? 'short_and_tired' : 'short_sleep';
    if (deltaKg !== null && deltaKg >= WEIGHT_JUMP_KG && daysAgo! <= JUMP_DAYS) return 'weight_jump';
    if (tired) return 'tired';
    if (weightKg !== null && (daysAgo === null || daysAgo > RECENT_WEIGH_IN_DAYS)) return 'first';
    return sleepMin !== null && sleepMin >= ENOUGH_SLEEP_MIN ? 'good_sleep' : 'steady';
  })();

  return {
    code,
    offerShort: input.sessionToday && tired,
    sleepGrade: sleepMin === null ? null : sleepMin >= ENOUGH_SLEEP_MIN ? 'enough' : sleepMin >= SHORT_SLEEP_MIN ? 'slightly_short' : 'short',
    weightDeltaKg: deltaKg,
    weightDaysAgo: daysAgo,
    weighInsMissing: Math.max(0, MIN_WEIGH_INS - input.recentWeighIns),
  };
}

const MIN_NIGHTS = 3;

/** Bedtime and wake time to start the sleep entry from: the middle one of ≥ 3 nights, to 10 minutes. */
export function usualSleep(nights: readonly { bedMin: number; wakeMin: number }[]): { bedMin: number; wakeMin: number } | null {
  const known = nights.filter((n) => Number.isFinite(n.bedMin) && Number.isFinite(n.wakeMin));
  if (known.length < MIN_NIGHTS) return null;
  return { bedMin: usualTime(known.map((n) => n.bedMin)), wakeMin: usualTime(known.map((n) => n.wakeMin)) };
}

/** Median of clock times, safe around midnight: measured from the first one. */
function usualTime(minutes: readonly number[]): number {
  const ref = minutes[0]!;
  const usual = ref + median(minutes.map((m) => clockDiffMinutes(ref, m)))!;
  const rounded = Math.round(usual / 10) * 10;
  return ((rounded % MINUTES_PER_DAY) + MINUTES_PER_DAY) % MINUTES_PER_DAY;
}
