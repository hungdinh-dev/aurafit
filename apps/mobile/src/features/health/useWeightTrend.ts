import { useMemo } from 'react';

import { localToday } from '@/features/coach/lib/clock';
import { useCurrentGoal } from '@/features/nutrition/api';
import { usePlanScreen } from '@/features/plan/hooks';

import { useWeighIns } from './api';
import { WEIGHT_FETCH_DAYS, weightView, type WeightGoalInput } from './weightTrendView';

/**
 * Data of the weight trend page (PRG-08): weigh-ins straight from `health_samples` (not
 * `daily_summaries`), the goal row (target weight, target date, start) and the planned pace of the
 * account's plan (NUT-17), folded into `weightView`.
 */
export function useWeightTrend() {
  const today = localToday();
  const weighIns = useWeighIns(WEIGHT_FETCH_DAYS);
  const goal = useCurrentGoal();
  const plan = usePlanScreen('account').plan;

  const g = goal.data ?? null;
  const targetKg = g && g.goal_type !== 'maintain' && g.target_weight_kg != null ? Number(g.target_weight_kg) : null;
  const targetDate = g?.target_date ?? null;
  const startDate = g?.effective_from ?? null;
  const plannedKgPerWeek = plan ? (plan.losing ? -plan.effectiveKgPerWeek : plan.gaining ? plan.effectiveKgPerWeek : 0) : null;
  const data = weighIns.data;

  const view = useMemo(() => {
    const goalInput: WeightGoalInput | null =
      targetKg != null && Number.isFinite(targetKg) ? { targetKg, targetDate, startDate, plannedKgPerWeek } : null;
    return weightView(data ?? [], today, goalInput);
  }, [data, today, targetKg, targetDate, startDate, plannedKgPerWeek]);

  return {
    today,
    view,
    weighIns: data ?? [],
    isLoading: weighIns.isLoading || goal.isLoading,
    isError: weighIns.isError,
    refetch: () => void weighIns.refetch(),
  };
}
