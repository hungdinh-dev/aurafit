/**
 * Numbers behind the Today v2 cards (PRG-05 FR-7, FR-8, BR-1 → BR-5): the weekly budget view of the
 * calorie card, the deficit caption and the geometry of the deficit bars (Today card and Stats).
 * Pure – the energy maths itself (TDEE + bonus, deficit) is `nutrition.dayEnergy` in @aurafit/core.
 */
import { time } from '@aurafit/core';

import type { DayEnergyRow } from '@/features/energy/useDayEnergy';

type LocalDate = time.LocalDate;

/** One day as the cards need it (built from the energy rows). */
export interface DayFigures {
  day: LocalDate;
  /** At least one meal logged (BR-3). */
  logged: boolean;
  intakeKcal: number;
  /** Plan target + activity bonus; `null` without targets. */
  targetKcal: number | null;
  /** intake − (TDEE + bonus); `null` when not logged or without TDEE. */
  deficitKcal: number | null;
  /** Plan target − TDEE (negative for a cut, 0 when maintaining); `null` without TDEE. */
  planDeficitKcal: number | null;
}

export type SegmentState = 'future' | 'unlogged' | 'today' | 'logged';

export interface WeekBudgetView {
  /** Σ day targets of the days that count (logged, today and later; unlogged past days are left out). */
  budgetKcal: number;
  /** Σ intake of the logged days, today included. */
  usedKcal: number;
  /** budget − used (negative = over). */
  leftKcal: number;
  /** Mean intake of the logged, closed days (today is provisional, BR-4); `null` when none. */
  avgLoggedKcal: number | null;
  /** Closed logged days that stayed within their target. */
  inTarget: number;
  /** Closed logged days (the denominator of `inTarget`). */
  closedLogged: number;
  segments: { day: LocalDate; state: SegmentState }[];
}

/**
 * Weekly budget of the calorie card's "Tuần" view (FR-7, NUT-11). A past day without meals counts as
 * on target (as in `nutrition.computeWeeklyBudget`), so neither its target nor its intake enters the
 * totals – a forgotten day does not inflate "còn cho tuần". `null` when some counted day has no target.
 */
export function weekBudgetView(days: readonly DayFigures[], today: LocalDate, fallbackTargetKcal: number | null = null): WeekBudgetView | null {
  let budget = 0;
  let used = 0;
  let closedSum = 0;
  let closedLogged = 0;
  let inTarget = 0;
  const segments: WeekBudgetView['segments'] = [];
  for (const d of days) {
    const cmp = time.compareDates(d.day, today);
    const state: SegmentState = cmp > 0 ? 'future' : cmp === 0 ? 'today' : d.logged ? 'logged' : 'unlogged';
    segments.push({ day: d.day, state });
    if (state === 'unlogged') continue;
    const target = d.targetKcal ?? fallbackTargetKcal;
    if (target === null) return null;
    budget += target;
    if (!d.logged) continue;
    used += d.intakeKcal;
    if (state === 'logged') {
      closedLogged += 1;
      closedSum += d.intakeKcal;
      if (d.intakeKcal <= target) inTarget += 1;
    }
  }
  const round = Math.round;
  return {
    budgetKcal: round(budget),
    usedKcal: round(used),
    leftKcal: round(budget - used),
    avgLoggedKcal: closedLogged ? round(closedSum / closedLogged) : null,
    inTarget,
    closedLogged,
    segments,
  };
}

/** How the deficit of a day is captioned (FR-8, BR-1b, BR-4, BR-6). */
export type DeficitCaption =
  | { kind: 'none' }
  | { kind: 'surplus'; provisional: boolean }
  | { kind: 'onPlan'; provisional: boolean }
  | { kind: 'deeper'; kcal: number; provisional: boolean }
  | { kind: 'short'; kcal: number; provisional: boolean };

/** Differences under this many kcal read as "đúng kế hoạch". */
export const ON_PLAN_TOLERANCE_KCAL = 20;

/**
 * Caption of the deficit number: surplus, on plan (±20), deeper than plan by X, or X short of the
 * plan; `provisional` on today (BR-4). `none` without a deficit (unlogged, BR-3).
 */
export function deficitCaption(input: { deficitKcal: number | null; vsPlanKcal: number | null; provisional: boolean }): DeficitCaption {
  const { deficitKcal, vsPlanKcal, provisional } = input;
  if (deficitKcal === null) return { kind: 'none' };
  if (deficitKcal > 0) return { kind: 'surplus', provisional };
  if (vsPlanKcal === null || Math.abs(vsPlanKcal) < ON_PLAN_TOLERANCE_KCAL) return { kind: 'onPlan', provisional };
  return vsPlanKcal < 0
    ? { kind: 'deeper', kcal: Math.round(-vsPlanKcal), provisional }
    : { kind: 'short', kcal: Math.round(vsPlanKcal), provisional };
}

export interface DeficitScale {
  /** Distance from the top of the plot to the zero axis, px. */
  axisY: number;
  pxPerKcal: number;
}

/** A week with only small numbers still uses this span, so a −50 day stays a small bar. */
export const DEFICIT_MIN_SPAN_KCAL = 900;

/**
 * Vertical scale of the deficit bars around the zero axis (FR-8): surpluses grow up, deficits down,
 * the plan line (BR-5) always fits, at least `minUpPx` above the axis (room for "chưa ghi").
 */
export function deficitScale(
  values: readonly (number | null)[],
  planKcal: number | null,
  heightPx: number,
  options: { minUpPx?: number; padPx?: number; minSpanKcal?: number } = {},
): DeficitScale {
  const minUp = options.minUpPx ?? 24;
  const pad = options.padPx ?? 4;
  const minSpan = options.minSpanKcal ?? DEFICIT_MIN_SPAN_KCAL;
  const nums = values.filter((v): v is number => v !== null && Number.isFinite(v));
  const plan = planKcal !== null && Number.isFinite(planKcal) ? planKcal : 0;
  const up = Math.max(0, plan, ...nums);
  const down = Math.max(0, -plan, ...nums.map((v) => -v));
  const usable = Math.max(1, heightPx - 2 * pad);
  let px = usable / Math.max(minSpan, up + down);
  const axisY = Math.min(heightPx - pad, Math.max(minUp, pad + up * px));
  if (down > 0) px = Math.min(px, (heightPx - pad - axisY) / down);
  if (up > 0) px = Math.min(px, Math.max(0, axisY - pad) / up);
  return { axisY, pxPerKcal: px };
}

/** Top and height of a bar for `value` (px from the plot top); at least `minPx` tall. */
export function barBox(value: number, scale: DeficitScale, minPx = 4): { top: number; height: number; up: boolean } {
  const height = Math.max(minPx, Math.abs(value) * scale.pxPerKcal);
  const up = value > 0;
  return { top: up ? scale.axisY - height : scale.axisY, height, up };
}

/** Plan line position (BR-5): a planned deficit below the axis, on the axis when maintaining (AC-8). */
export function planLineY(planKcal: number | null, scale: DeficitScale): number {
  return scale.axisY - (planKcal ?? 0) * scale.pxPerKcal;
}

/**
 * The target row in force on `day` (PRG-05 BR-2): the newest `effective_from` ≤ day. `history` is
 * newest first (as `useCurrentTargets` returns it); `null` when the day is older than all of it.
 */
export function targetsOn<T extends { effective_from: string }>(history: readonly T[], day: LocalDate): T | null {
  return history.find((row) => time.compareDates(row.effective_from, day) <= 0) ?? null;
}

/** Card numbers of an energy row (`useEnergyRange`). */
export function figuresOf(row: DayEnergyRow): DayFigures {
  const target = row.energy?.targetKcal ?? (row.planTargetKcal !== null ? row.planTargetKcal + row.bonus.bonusKcal : null);
  return {
    day: row.day,
    logged: row.logged,
    intakeKcal: row.intakeKcal,
    targetKcal: target,
    deficitKcal: row.logged ? (row.energy?.deficitKcal ?? null) : null,
    planDeficitKcal: row.energy?.planDeficitKcal ?? null,
  };
}
