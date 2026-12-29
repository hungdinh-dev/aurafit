import type { nutrition } from '@aurafit/core';
import type { TablesInsert } from '@aurafit/db';

import { toJsonValue } from '@/features/coach/lib/json';

export type PlanToApply = { input: nutrition.PlanInput; plan: nutrition.PlanSummary; today: string };

/**
 * The two rows that make a plan the user's own from `today` (`useApplyPlan`). With a measured TDEE in
 * the input, `explanation.tdeeSource` is `provided`: the weekly review reads exactly that to know the
 * TDEE in use is not the formula's.
 */
export function planRows(userId: string, { input, plan, today }: PlanToApply): { goal: TablesInsert<'goals'>; target: TablesInsert<'nutrition_targets'> } {
  const targetKg = input.goal === 'maintain' || input.targetWeightKg == null ? null : Math.round(input.targetWeightKg * 10) / 10;
  return {
    goal: {
      user_id: userId,
      goal_type: input.goal,
      pace: input.pace,
      target_weight_kg: targetKg,
      effective_from: today,
      ...(targetKg != null && input.targetDate ? { target_date: input.targetDate } : null),
    },
    target: {
      user_id: userId,
      reason: 'manual',
      effective_from: today,
      ...plan.result.targets,
      explanation: toJsonValue({ ...plan.result.explanation, origin: 'plan' }),
    },
  };
}
