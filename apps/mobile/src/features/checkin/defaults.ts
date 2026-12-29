/**
 * What the morning check-in (HLT-02, HLT-04; board CI1) shows before the user touches it: the last
 * weigh-in and the usual night. Shown dim and never saved by themselves, see `form.ts`. Pure – tested
 * in `__tests__/defaults.test.ts`.
 */
import { health, time, type coach } from '@aurafit/core';

export interface SleepTimes {
  /** Minutes after midnight. */
  bedMin: number;
  wakeMin: number;
  /** Measured by a device: less than the time in bed. */
  asleepMin?: number;
}

/** Same limits as the weight sheet (`health/components/WeightLogSheet`). */
export const WEIGHT_LIMITS = { min: 25, max: 350 } as const;
/** Shorter or longer than this is a wrong bedtime or wake time, not a night (our own rule). */
const SLEEP_LIMITS_MIN = { min: 60, max: 960 } as const;
export const SLEEP_STEP_MIN = 10;
/** Nights the usual times are read from. */
export const NIGHT_DAYS = 21;
/** Nothing known yet: somewhere to start from (our own rule). */
const START_WEIGHT_KG = 60;
const START_SLEEP: SleepTimes = { bedMin: 23 * 60, wakeMin: 6 * 60 + 30 };

export const round1 = (kg: number): number => Math.round(kg * 10) / 10;

const inBedMinutes = ({ bedMin, wakeMin }: SleepTimes): number => health.sleepDurationFromClock(bedMin, wakeMin);

export const sleepMinutes = (times: SleepTimes): number => times.asleepMin ?? inBedMinutes(times);

export function isNight(times: SleepTimes): boolean {
  const min = inBedMinutes(times);
  return min >= SLEEP_LIMITS_MIN.min && min <= SLEEP_LIMITS_MIN.max;
}

function lastBefore(weighIns: readonly health.WeighIn[], today: string): health.WeighIn | null {
  return weighIns.reduce<health.WeighIn | null>((last, w) => (w.date < today && (!last || w.date >= last.date) ? w : last), null);
}

/**
 * The weigh-in the reply compares with. The weight typed in the survey (`surveyDay`) is not one: the
 * first morning on the scale is the first mark.
 */
export function previousWeighIn(weighIns: readonly health.WeighIn[], today: string, surveyDay: string | null): health.WeighIn | null {
  const last = lastBefore(weighIns, today);
  return last && last.date !== surveyDay ? last : null;
}

export type WeightNote = 'yesterday' | 'daysAgo' | 'last' | 'survey' | 'suggested';

export function weightDefault(
  weighIns: readonly health.WeighIn[],
  today: string,
  surveyDay: string | null,
): { kg: number; note: WeightNote; daysAgo: number } {
  const last = lastBefore(weighIns, today);
  if (!last) return { kg: START_WEIGHT_KG, note: 'suggested', daysAgo: 0 };
  const daysAgo = time.diffDays(last.date, today);
  const recent: WeightNote = daysAgo === 1 ? 'yesterday' : 'daysAgo';
  return {
    kg: round1(last.weightKg),
    note: last.date === surveyDay ? 'survey' : daysAgo <= health.RECENT_WEIGH_IN_DAYS ? recent : 'last',
    daysAgo,
  };
}

/** Nights before `today` with a known bedtime. */
export function nightsOf(facts: readonly Pick<coach.WeekFact, 'date' | 'sleepMin' | 'bedMin'>[], today: string): SleepTimes[] {
  return facts.flatMap(({ date, sleepMin, bedMin }) =>
    date < today && sleepMin !== null && bedMin !== null
      ? [{ bedMin, wakeMin: (bedMin + Math.round(sleepMin)) % time.MINUTES_PER_DAY }]
      : [],
  );
}

export function sleepDefault(nights: readonly SleepTimes[], nowMin: number): { times: SleepTimes; note: 'usual' | 'suggested' } {
  const usual = health.usualSleep(nights);
  const times = usual ?? START_SLEEP;
  // Up earlier than usual: a wake time still to come would be ticked by mistake.
  const upNow = { ...times, wakeMin: Math.floor(nowMin / SLEEP_STEP_MIN) * SLEEP_STEP_MIN };
  if (times.wakeMin > upNow.wakeMin && isNight(upNow)) return { times: upNow, note: 'suggested' };
  return { times, note: usual ? 'usual' : 'suggested' };
}
