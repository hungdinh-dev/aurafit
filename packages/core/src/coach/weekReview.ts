/**
 * HLT-07 – the weekly meeting, about two minutes from Sunday 17:00 to Wednesday: is the week logged
 * well enough, what got better, one thing worth noticing (PRG-10), what changes next week.
 * What counts as enough, as better and as worth noticing is our own rule.
 *
 * `weekFinding` compares days with days of the same person. It finds an association, never a cause:
 * eating more after a short night may as well come from the party that made the night short. The app
 * words it that way and asks whether it rings true.
 */
import { COMPLETE_DAY_BMR_SHARE } from '../health/adaptiveTdee';
import type { GoalType } from '../nutrition/types';
import { addDays, compareDates, isoWeekday, maxDate, startOfWeek, type LocalDate } from '../time';
import { MIN_MEALS_FOR_FULL_DAY } from './dayFacts';
import { planWeekOf } from './planWeek';
import { checkedIn, proteinDone, type WeekFact } from './weekFacts';

// 1. Is the week logged well enough? ------------------------------------------------------------

/** The user's answer about a day (`intake_day_marks`): leave it out, or "I really ate this little". */
export type IntakeMark = 'skip' | 'complete';
export type WeekDayState = 'logged' | 'low' | 'empty' | 'skipped' | 'confirmed' | 'today' | 'future';
export interface WeekDay {
  date: LocalDate;
  /** `low` and `empty` are the days to ask about. */
  state: WeekDayState;
  kcal: number | null;
}

/** Without a known resting energy: a day under this share of the target looks unfinished. */
const LOW_TARGET_SHARE = 0.4;
/** Neither is known. */
const LOW_KCAL = 800;

/** So little that food is probably missing from the log; the same limit as the TDEE estimate. */
export function isLowDay(kcal: number, ctx: { bmrKcal: number | null; targetKcal: number | null }): boolean {
  const least = ctx.bmrKcal ? ctx.bmrKcal * COMPLETE_DAY_BMR_SHARE : ctx.targetKcal ? ctx.targetKcal * LOW_TARGET_SHARE : LOW_KCAL;
  return kcal < least;
}

export function weekDayStates(
  days: readonly { date: LocalDate; kcal: number | null; mark: IntakeMark | null }[],
  ctx: { today: LocalDate; bmrKcal: number | null; targetKcal: number | null },
): WeekDay[] {
  return days.map((d) => ({ date: d.date, state: stateOf(d, ctx), kcal: d.kcal }));
}

function stateOf({ date, kcal, mark }: { date: LocalDate; kcal: number | null; mark: IntakeMark | null }, ctx: Parameters<typeof weekDayStates>[1]): WeekDayState {
  const ahead = compareDates(date, ctx.today);
  if (ahead > 0) return 'future';
  if (mark === 'skip') return 'skipped';
  const eaten = kcal !== null && kcal > 0 ? kcal : null;
  if (mark === 'complete' && eaten !== null) return 'confirmed';
  if (eaten !== null && !isLowDay(eaten, ctx)) return 'logged';
  if (ahead === 0) return 'today';
  return eaten === null ? 'empty' : 'low';
}

/**
 * `loggedDays`: with fewer days of food the meeting draws no conclusion from the week.
 * `weighIns`: with fewer the weight alone says little; food, training and sleep are still compared.
 */
export const WEEK_ENOUGH = { loggedDays: 4, weighIns: 3 } as const;

/** `loggedDays`: days `logged` or `confirmed`. */
export function weekIsEnough({ loggedDays }: { loggedDays: number }): boolean {
  return loggedDays >= WEEK_ENOUGH.loggedDays;
}

// When ------------------------------------------------------------------------------------------

/** Sunday, for the row on Today: before this the week is not over. */
export const MEETING_FROM_MIN = 17 * 60;
/** Wednesday. */
export const MEETING_LAST_WEEKDAY = 3;

/** Week the meeting is about on `today`: Sunday → this week, Monday to Wednesday → last week, else null. */
export function meetingWeek(today: LocalDate): { weekStart: LocalDate; weekEnd: LocalDate } | null {
  const day = isoWeekday(today);
  if (day !== 7 && day > MEETING_LAST_WEEKDAY) return null;
  const weekStart = day === 7 ? startOfWeek(today) : addDays(startOfWeek(today), -7);
  return { weekStart, weekEnd: addDays(weekStart, 6) };
}

/** The meeting to offer now, `null` when there is none. `doneWeeks`: Mondays of the weeks already met. */
export function meetingDue(input: {
  today: LocalDate;
  nowMin: number;
  planStart: LocalDate | null;
  doneWeeks: readonly LocalDate[];
}): { weekStart: LocalDate; weekEnd: LocalDate } | null {
  const week = meetingWeek(input.today);
  if (!week || input.planStart === null || input.doneWeeks.includes(week.weekStart)) return null;
  if (input.today === week.weekEnd && input.nowMin < MEETING_FROM_MIN) return null;
  return compareDates(week.weekStart, firstMeetingWeek(input.planStart)) < 0 ? null : week;
}

/** Sunday of the next meeting, for the plan. A meeting still open from last week is `meetingDue`. */
export function nextMeetingDate(input: { today: LocalDate; planStart: LocalDate; doneWeeks: readonly LocalDate[] }): LocalDate {
  let weekStart = maxDate(startOfWeek(input.today), firstMeetingWeek(input.planStart));
  while (input.doneWeeks.includes(weekStart)) weekStart = addDays(weekStart, 7);
  return addDays(weekStart, 6);
}

/** Monday of week 1: the days before it are too few to talk about. */
function firstMeetingWeek(planStart: LocalDate): LocalDate {
  return planWeekOf(planStart, planStart).firstMonday;
}

// 2. What got better? ---------------------------------------------------------------------------

export type CompareCode = 'lift' | 'weight' | 'protein_days' | 'sleep' | 'workouts';
export interface CompareRow {
  code: CompareCode;
  now: number;
  /** The week before. */
  before: number | null;
  /** In the first week of the plan. */
  first: number | null;
  /** Against `before`; `neutral` = nothing to judge it by. */
  tone: 'better' | 'same' | 'worse' | 'neutral';
  lift?: { slug: string; metric: 'load' | 'reps' | 'time' };
}

/** A change up to this much says nothing (kg, kg while keeping the weight, minutes of sleep). */
const SAME = { weightKg: 0.1, keepWeightKg: 0.5, sleepMin: 10 } as const;
const MIN_NIGHTS_FOR_AVERAGE = 3;

const change = (now: number, before: number): number => Math.round((now - before) * 100) / 100;
const round1 = (x: number): number => Math.round(x * 10) / 10;

function toneOf(now: number, before: number | null, better: 'higher' | 'lower' = 'higher', same = 0): CompareRow['tone'] {
  if (before === null) return 'neutral';
  const by = change(now, before);
  if (Math.abs(by) <= same) return 'same';
  return by > 0 === (better === 'higher') ? 'better' : 'worse';
}

function weightTone(now: number, before: number | null, goal: GoalType | null): CompareRow['tone'] {
  if (goal === null || before === null) return 'neutral';
  if (goal === 'maintain') return Math.abs(change(now, before)) <= SAME.keepWeightKg ? 'same' : 'worse';
  return toneOf(now, before, goal === 'gain_muscle' ? 'higher' : 'lower', SAME.weightKg);
}

/** Days with enough protein, `null` when no day can be judged. */
function proteinDays(facts: readonly WeekFact[]): number | null {
  const known = facts.filter((f) => f.kcal !== null && f.proteinTargetG !== null);
  return known.length > 0 ? known.filter(proteinDone).length : null;
}

function averageSleep(facts: readonly WeekFact[]): number | null {
  const nights = facts.flatMap((f) => f.sleepMin ?? []);
  return nights.length >= MIN_NIGHTS_FOR_AVERAGE ? Math.round(mean(nights)) : null;
}

/**
 * Days trained, as the weekly task counts them (two sessions on one day are one). `null` for a week
 * without any log at all: the user was not here (yet).
 */
function daysTrained(facts: readonly WeekFact[]): number | null {
  const here = facts.some((f) => f.kcal !== null || f.waterMl > 0 || f.walkMin > 0 || f.workouts > 0 || checkedIn(f));
  return here ? facts.filter((f) => f.workouts > 0).length : null;
}

/** This week against the one before and the start of the plan. Only what is known gets a row. */
export function weekComparison(input: {
  facts: readonly WeekFact[];
  previous: readonly WeekFact[];
  /** Days of the first week of the plan, `null` when that is this week or the one before. */
  firstWeek?: readonly WeekFact[] | null;
  goal: GoalType | null;
  trendNowKg: number | null;
  trendBeforeKg: number | null;
  trendFirstKg: number | null;
  lift: { slug: string; metric: 'load' | 'reps' | 'time'; now: number; before: number | null; first: number | null } | null;
}): CompareRow[] {
  const { facts, previous, goal, lift } = input;
  const firstWeek = input.firstWeek ?? [];
  const rows: CompareRow[] = [];
  if (lift) {
    const { slug, metric, now, before, first } = lift;
    rows.push({ code: 'lift', now, before, first, tone: toneOf(now, before), lift: { slug, metric } });
  }
  if (input.trendNowKg !== null) {
    // Judge what is shown: one decimal.
    const now = round1(input.trendNowKg);
    const before = input.trendBeforeKg === null ? null : round1(input.trendBeforeKg);
    const first = input.trendFirstKg === null ? null : round1(input.trendFirstKg);
    rows.push({ code: 'weight', now, before, first, tone: weightTone(now, before, goal) });
  }
  const protein = proteinDays(facts);
  if (protein !== null) {
    const before = proteinDays(previous);
    rows.push({ code: 'protein_days', now: protein, before, first: proteinDays(firstWeek), tone: toneOf(protein, before) });
  }
  const sleep = averageSleep(facts);
  if (sleep !== null) {
    const before = averageSleep(previous);
    rows.push({ code: 'sleep', now: sleep, before, first: averageSleep(firstWeek), tone: toneOf(sleep, before, 'higher', SAME.sleepMin) });
  }
  const workouts = daysTrained(facts);
  const workoutsBefore = daysTrained(previous);
  // Someone who does not train gets no row about it.
  if (workouts !== null && (workouts > 0 || (workoutsBefore ?? 0) > 0)) {
    rows.push({ code: 'workouts', now: workouts, before: workoutsBefore, first: daysTrained(firstWeek), tone: toneOf(workouts, workoutsBefore) });
  }
  return rows;
}

export type CompareNote = 'strength_up_weight_down' | 'strength_up' | 'weight_on_course' | 'protein_up' | 'sleep_up' | 'nothing_yet';

/** The one sentence under the comparison: the best thing that is true this week. */
export function comparisonNote(rows: readonly CompareRow[], goal: GoalType | null): CompareNote {
  const is = (code: CompareCode, tone: CompareRow['tone']): boolean => rows.some((r) => r.code === code && r.tone === tone);
  const losing = goal === 'lose_fat' || goal === 'recomp';
  if (is('lift', 'better')) return losing && is('weight', 'better') ? 'strength_up_weight_down' : 'strength_up';
  if (is('weight', goal === 'maintain' ? 'same' : 'better')) return 'weight_on_course';
  if (is('protein_days', 'better')) return 'protein_up';
  if (is('sleep', 'better')) return 'sleep_up';
  return 'nothing_yet';
}

// 3. One thing worth noticing -------------------------------------------------------------------

/**
 * sleep_kcal       – short nights / enough sleep: kcal of the day that follows, only when more
 * weekend_kcal     – Saturday and Sunday / weekdays: kcal, only when more
 * training_protein – training days / other days: protein, more or less
 * training_sleep   – nights after a training day / other nights: minutes, more or less
 */
export type WeekFindingCode = 'sleep_kcal' | 'weekend_kcal' | 'training_protein' | 'training_sleep';
export interface WeekFinding {
  code: WeekFindingCode;
  /** a = the group named first. Whole kcal, grams or minutes. */
  a: { mean: number; days: number };
  b: { mean: number; days: number };
  certainty: 'medium' | 'good';
}

/** Under 6 h 30 is a short night here. */
const SHORT_NIGHT_MIN = 390;
const MIN_GROUP_DAYS = 5;
const GOOD_GROUP_DAYS = 8;
/**
 * Welch t a difference needs. A code that may go either way has two chances to look like something, so
 * it asks for more: with 1.7 it was wrong for 7–10 % of the simulated people without any pattern, with
 * 2.05 for about 5 %, like the others (`weekReview.sim.test.ts`).
 */
const MIN_T = { oneWay: 1.7, eitherWay: 2.05, good: 2.6 } as const;

interface Comparison {
  code: WeekFindingCode;
  /** Group a, or b; `null` = unknown. */
  inA: (f: WeekFact) => boolean | null;
  value: (f: WeekFact, nights: ReadonlyMap<LocalDate, number | null>) => number | null;
  /** Smallest difference worth telling. */
  least: number;
  /** Only when a is the higher one. */
  oneWay: boolean;
}

const COMPARISONS: readonly Comparison[] = [
  { code: 'sleep_kcal', inA: (f) => (f.sleepMin === null ? null : f.sleepMin < SHORT_NIGHT_MIN), value: (f) => f.kcal, least: 150, oneWay: true },
  { code: 'weekend_kcal', inA: (f) => isoWeekday(f.date) >= 6, value: (f) => f.kcal, least: 150, oneWay: true },
  { code: 'training_protein', inA: (f) => f.workouts > 0, value: (f) => (f.kcal === null ? null : f.proteinG), least: 15, oneWay: false },
  { code: 'training_sleep', inA: (f) => f.workouts > 0, value: (f, nights) => nights.get(addDays(f.date, 1)) ?? null, least: 20, oneWay: false },
];

function mean(xs: readonly number[]): number {
  return xs.reduce((a, b) => a + b, 0) / xs.length;
}

/** Variance of the mean. */
function meanVariance(xs: readonly number[]): number {
  const m = mean(xs);
  return xs.reduce((a, x) => a + (x - m) ** 2, 0) / (xs.length - 1) / xs.length;
}

/** A day whose food log looks finished. Give `ctx` when the resting energy or the target is known. */
export function looksComplete(f: WeekFact, ctx: Parameters<typeof isLowDay>[1] = { bmrKcal: null, targetKcal: null }): boolean {
  return f.kcal !== null && new Set(f.slots).size >= MIN_MEALS_FOR_FULL_DAY && !isLowDay(f.kcal, ctx);
}

/**
 * The clearest difference in 4–8 weeks of days, `null` when nothing is sure enough. Pass finished
 * days (not today). `completeDay` decides which days count at all, `exclude` holds the codes the user
 * said no to.
 *
 * Four codes are four chances to be wrong: at one meeting about 1 in 5 people without any pattern are
 * still told about one, and over the meetings of a 12-week plan more than half. So the app asks
 * whether it is true instead of stating it.
 */
export function weekFinding(
  facts: readonly WeekFact[],
  options: { exclude?: readonly WeekFindingCode[]; completeDay?: (f: WeekFact) => boolean } = {},
): WeekFinding | null {
  const complete = options.completeDay ?? ((f: WeekFact) => looksComplete(f));
  const days = facts.filter((f) => complete(f));
  const nights = new Map(facts.map((f) => [f.date, f.sleepMin]));
  let best: { t: number; finding: WeekFinding } | null = null;
  for (const c of COMPARISONS) {
    if (options.exclude?.includes(c.code)) continue;
    const a: number[] = [];
    const b: number[] = [];
    for (const f of days) {
      const group = c.inA(f);
      const value = c.value(f, nights);
      if (group !== null && value !== null) (group ? a : b).push(value);
    }
    if (Math.min(a.length, b.length) < MIN_GROUP_DAYS) continue;
    const diff = mean(a) - mean(b);
    const size = c.oneWay ? diff : Math.abs(diff);
    if (size < c.least) continue;
    const t = size / Math.sqrt(meanVariance(a) + meanVariance(b));
    if (t < (c.oneWay ? MIN_T.oneWay : MIN_T.eitherWay) || (best && t <= best.t)) continue;
    const good = t >= MIN_T.good && Math.min(a.length, b.length) >= GOOD_GROUP_DAYS;
    best = {
      t,
      finding: {
        code: c.code,
        a: { mean: Math.round(mean(a)), days: a.length },
        b: { mean: Math.round(mean(b)), days: b.length },
        certainty: good ? 'good' : 'medium',
      },
    };
  }
  return best?.finding ?? null;
}
