/**
 * The numbers of the Plan tab in plain steps (board P6): the goal in one line, from resting burn to
 * what to eat, and the paces side by side. Everything comes from the targets in use and core's plan
 * summary, nothing is calculated here a second way. Pure – tested in `__tests__/whyNumbers.test.ts`.
 */
import type { nutrition } from '@aurafit/core';

import type { TargetExplanation } from '@/features/nutrition/api';

const round1 = (x: number): number => Math.round(x * 10) / 10;

/** Keys under `plan:tab.goal`; `name` = only the goal, no numbers. */
export type GoalLine = { key: 'down' | 'up'; fromKg: number; toKg: number } | { key: 'keep'; kg: number } | { key: 'name' };

export function goalLine(input: {
  goal: nutrition.GoalType;
  startKg: number | null;
  targetKg: number | null;
  /** Weight of today, for a plan that keeps it. */
  nowKg: number | null;
  hideNumbers: boolean;
}): GoalLine {
  const { goal, startKg, targetKg, nowKg, hideNumbers } = input;
  if (hideNumbers) return { key: 'name' };
  if (goal === 'maintain') return nowKg === null ? { key: 'name' } : { key: 'keep', kg: round1(nowKg) };
  if (startKg === null || targetKg === null) return { key: 'name' };
  const fromKg = round1(startKg);
  const toKg = round1(targetKg);
  const down = toKg < fromKg;
  // A target on the other side of the start (typed wrong, or passed since) makes no sentence.
  if (toKg === fromKg || down === (goal === 'gain_muscle')) return { key: 'name' };
  return { key: down ? 'down' : 'up', fromKg, toKg };
}

/** Weight at the start of the plan line, else the first weigh-in since the plan began. */
export function startWeightKg(input: { planFromKg: number | null; start: string; weighIns: readonly { date: string; weightKg: number }[] }): number | null {
  if (input.planFromKg !== null) return input.planFromKg;
  const since = input.weighIns.filter((w) => w.date >= input.start).sort((a, b) => a.date.localeCompare(b.date));
  return since[0]?.weightKg ?? null;
}

export interface EnergySteps {
  /** Resting burn and what the day adds; null when only the total is known. */
  rest: { restKcal: number; moveKcal: number } | null;
  burnKcal: number;
  /** Eating less (−) or more (+) than that; null when the plan keeps the weight. */
  change: { kcal: number; kgPerWeek: number | null } | null;
  eatKcal: number;
}

/** A smaller difference comes from rounding the target to tens. */
const ROUNDING_KCAL = 10;

/** `row` = the targets in use, so the steps always end at the number on the screen. */
export function energySteps(
  row: { kcal: number; tdee_kcal: number | null },
  explanation: TargetExplanation,
  plan: nutrition.PlanSummary | null,
): EnergySteps | null {
  const burnKcal = row.tdee_kcal ?? explanation.tdeeKcal ?? plan?.tdeeKcal;
  if (burnKcal === undefined) return null;
  const restKcal = explanation.bmrKcal ?? plan?.result.explanation.bmrKcal;
  const kcal = row.kcal - burnKcal;
  const samePlan = plan?.kcal === row.kcal ? plan.effectiveKgPerWeek : null;
  const kgPerWeek = explanation.effectiveKgPerWeek ?? samePlan;
  return {
    rest: restKcal !== undefined && restKcal < burnKcal ? { restKcal, moveKcal: burnKcal - restKcal } : null,
    burnKcal,
    change: Math.abs(kcal) < ROUNDING_KCAL ? null : { kcal, kgPerWeek: kgPerWeek === null ? null : Math.abs(kgPerWeek) },
    eatKcal: row.kcal,
  };
}

export interface PaceRow {
  pace: nutrition.ResolvedPace;
  kcal: number;
  kgPerWeek: number;
  weeks: number | null;
  current: boolean;
}

/** "Express" is not for everybody: only shown when it is the pace in use. The row in use has the saved numbers. */
export function paceRows(
  compare: readonly { pace: nutrition.ResolvedPace; plan: nutrition.PlanSummary }[],
  current: nutrition.ResolvedPace | null,
  inUse: { kcal: number; kgPerWeek: number | null } | null,
): PaceRow[] {
  return compare
    .filter((c) => c.pace !== 'hard' || current === 'hard')
    .map(({ pace, plan }) => {
      const mine = pace === current;
      return {
        pace,
        kcal: mine && inUse ? inUse.kcal : plan.kcal,
        kgPerWeek: (mine ? inUse?.kgPerWeek : null) ?? plan.effectiveKgPerWeek,
        weeks: plan.weeks === null ? null : Math.max(1, Math.ceil(plan.weeks)),
        current: mine,
      };
    });
}
