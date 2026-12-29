/**
 * PRG-07 – where the user is in the 12-week plan: 3 stages (get used to it, find a rhythm, keep it
 * going), counted from the day the goal was chosen. The length, the stages and when week 1 starts
 * are our own rule. Weeks run Monday to Sunday.
 */
import { addDays, compareDates, diffDays, isoWeekday, startOfWeek, type LocalDate } from '../time';

export const PLAN_ROUND_WEEKS = 12;
export type PlanStage = 1 | 2 | 3;
export const PLAN_STAGE_WEEKS: Readonly<Record<PlanStage, { from: number; to: number }>> = {
  1: { from: 1, to: 2 },
  2: { from: 3, to: 6 },
  3: { from: 7, to: 12 },
};
/** Later than Thursday, too little of the calendar week is left to call it week 1. */
const LAST_WEEKDAY_TO_START = 4;

/** A `goals` row: every edit of the goal adds one. */
export interface GoalStart {
  goalType: string;
  effectiveFrom: LocalDate;
  /** ISO time, to know which of two rows of the same day was saved last. */
  createdAt: string;
}

/**
 * First day of the goal in use: the earliest `effectiveFrom` of the last unbroken run of the same
 * goal type (editing the numbers does not restart the 12 weeks). Rows after `today` are ignored. Of
 * several rows of one day only the last saved counts: a goal replaced the same day was never in use.
 */
export function planStart(goals: readonly GoalStart[], today: LocalDate): LocalDate | null {
  const byDay = new Map<LocalDate, GoalStart>();
  for (const g of goals) {
    const kept = byDay.get(g.effectiveFrom);
    if (compareDates(g.effectiveFrom, today) <= 0 && (!kept || g.createdAt > kept.createdAt)) byDay.set(g.effectiveFrom, g);
  }
  const newestFirst = [...byDay.values()].sort((a, b) => compareDates(b.effectiveFrom, a.effectiveFrom));
  let start: LocalDate | null = null;
  for (const g of newestFirst) {
    if (g.goalType !== newestFirst[0]!.goalType) break;
    start = g.effectiveFrom;
  }
  return start;
}

export interface PlanWeek {
  start: LocalDate;
  /** Monday of week 1. */
  firstMonday: LocalDate;
  /** 1, 2, … */
  round: number;
  /** 1–12 inside the round. */
  week: number;
  stage: PlanStage;
  /** Calendar week of the date. */
  weekStart: LocalDate;
  weekEnd: LocalDate;
  /** 1 = Monday. */
  dayOfWeek: number;
  /** Round 1, week 1. */
  firstWeek: boolean;
}

/**
 * Plan week of `date`. A plan started from Monday to Thursday has that calendar week as week 1; from
 * Friday to Sunday week 1 starts the next Monday, and the days before it count as week 1 too. After
 * week 12 comes week 1 of the next round.
 */
export function planWeekOf(start: LocalDate, date: LocalDate): PlanWeek {
  const monday = startOfWeek(start);
  const firstMonday = isoWeekday(start) <= LAST_WEEKDAY_TO_START ? monday : addDays(monday, 7);
  const index = Math.max(0, Math.floor(diffDays(firstMonday, date) / 7));
  const round = Math.floor(index / PLAN_ROUND_WEEKS) + 1;
  const week = (index % PLAN_ROUND_WEEKS) + 1;
  const weekStart = startOfWeek(date);
  return {
    start,
    firstMonday,
    round,
    week,
    stage: week <= PLAN_STAGE_WEEKS[1].to ? 1 : week <= PLAN_STAGE_WEEKS[2].to ? 2 : 3,
    weekStart,
    weekEnd: addDays(weekStart, 6),
    dayOfWeek: isoWeekday(date),
    firstWeek: index === 0,
  };
}
