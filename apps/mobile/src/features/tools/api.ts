import type { nutrition } from '@aurafit/core';
import type { TablesUpdate } from '@aurafit/db';
import { useMutation, useQueryClient } from '@tanstack/react-query';

import { toJsonValue } from '@/features/coach/lib/json';
import { useAuth } from '@/lib/auth';
import { assertSupabase, supabase } from '@/lib/supabase';

import { birthDateForAge, type ProfileField, type TdeeInputs } from './tdee';

export type ApplyTargetsInput = {
  inputs: TdeeInputs;
  /** Goal / pace actually shown (a blocked weight loss falls back to maintain). */
  goal: nutrition.GoalType;
  pace: nutrition.ResolvedPace | null;
  result: nutrition.CalculatorTargets;
  /** Profile fields that differ from the stored profile (`profileChanges`). */
  changes: readonly ProfileField[];
  today: string;
};

/**
 * "Dùng làm mục tiêu" (CalcTdee mockup): the same writes as finishing onboarding
 * (`useFinishOnboarding`), limited to what changed –
 * 1. profile fields the user edited in the calculator (sex, birth date, height, activity, body fat);
 * 2. a new weigh-in when the weight differs from the latest one;
 * 3. a new `goals` row (goal, pace, target weight) effective today;
 * 4. a `manual` `nutrition_targets` row effective today (clients may only insert `manual` rows) with
 *    the calculator's explanation – the weekly review keeps adapting from there.
 */
export function useApplyCalculatorTargets() {
  const qc = useQueryClient();
  const { user } = useAuth();
  return useMutation({
    mutationFn: async ({ inputs, goal, pace, result, changes, today }: ApplyTargetsInput) => {
      if (!user) throw new Error('not_signed_in');
      assertSupabase();

      const profile: TablesUpdate<'profiles'> = {};
      if (changes.includes('sex')) profile.sex = inputs.sex;
      if (changes.includes('age')) profile.birth_date = birthDateForAge(inputs.ageYears, today);
      if (changes.includes('height')) profile.height_cm = inputs.heightCm;
      if (changes.includes('activity')) profile.activity_level = inputs.activity;
      if (changes.includes('bodyFat') && inputs.knowsBodyFat) profile.body_fat_pct = inputs.bodyFatPct;
      if (Object.keys(profile).length > 0) {
        const { error } = await supabase.from('profiles').update(profile).eq('user_id', user.id);
        if (error) throw error;
      }

      if (changes.includes('weight')) {
        const { error } = await supabase.from('health_samples').insert({
          user_id: user.id,
          type: 'weight',
          unit: 'kg',
          value: Math.round(inputs.weightKg * 10) / 10,
          source: 'manual',
          start_at: new Date().toISOString(),
          local_date: today,
          metadata: { origin: 'calculator' },
        });
        if (error) throw error;
      }

      const { error: goalError } = await supabase.from('goals').insert({
        user_id: user.id,
        goal_type: goal,
        pace: pace ?? 'auto',
        target_weight_kg: goal === 'maintain' ? null : Math.round(inputs.targetWeightKg * 10) / 10,
        effective_from: today,
      });
      if (goalError) throw goalError;

      const { error: targetError } = await supabase.from('nutrition_targets').insert({
        user_id: user.id,
        reason: 'manual',
        effective_from: today,
        ...result.targets,
        explanation: toJsonValue({
          ...result.explanation,
          origin: 'calculator',
          bmrFormula: result.energy.bmr.formula,
          leanMassKg: result.energy.bmr.leanMassKg,
        }),
      });
      if (targetError) throw targetError;
    },
    onSuccess: () =>
      Promise.all([
        qc.invalidateQueries({ queryKey: ['nutrition'] }),
        qc.invalidateQueries({ queryKey: ['profile'] }),
        qc.invalidateQueries({ queryKey: ['health'] }),
      ]),
  });
}
