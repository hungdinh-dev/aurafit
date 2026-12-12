import { isRecord } from '@/features/coach/lib/json';

import {
  isActivity,
  isExperience,
  isGoal,
  isPace,
  isSex,
  isStrictness,
  type ChoiceValue,
  type SurveyDraft,
} from './draft';

/**
 * "Redo my plan" starts from what the account already has: profile (sex, birth year, height,
 * activity), latest weight, current goal, coach settings and the previous survey answers for the
 * questions that only live there (focus, obstacle, training, custom questions).
 */
export type RedoSource = {
  profile: {
    sex: string | null;
    birth_date: string | null;
    height_cm: number | null;
    activity_level: string | null;
    experience_level?: string | null;
  } | null;
  weightKg: number | null;
  goal: { goal_type: string; pace: string; target_weight_kg: number | null; target_date?: string | null } | null;
  coach: { strictness: string; free_days_per_week: number } | null;
  /** `survey_responses.answers` of the last save. */
  lastAnswers: unknown;
};

const isStringArray = (v: unknown): v is string[] => Array.isArray(v) && v.every((x) => typeof x === 'string');

export function redoPrefill(src: RedoSource): Partial<SurveyDraft> {
  const out: Partial<SurveyDraft> = {};
  const choices: Record<string, ChoiceValue> = {};

  // Answers of the last survey first; account data below wins where both exist.
  const last = isRecord(src.lastAnswers) ? src.lastAnswers : {};
  for (const [key, value] of Object.entries(last)) {
    if (key === 'training' && isRecord(value)) {
      if (isStringArray(value.kinds) && value.kinds.length) choices.training = value.kinds;
      if (Array.isArray(value.days)) {
        out.trainingDays = value.days.filter((d): d is number => Number.isInteger(d) && d >= 1 && d <= 7);
      }
    } else if (['focus', 'obstacle', 'mind'].includes(key) || key.startsWith('custom_')) {
      if (typeof value === 'string' || (isStringArray(value) && value.length)) choices[key] = value;
    }
  }

  const p = src.profile;
  if (p) {
    if (isSex(p.sex)) out.sex = p.sex;
    const year = Number(p.birth_date?.slice(0, 4));
    if (Number.isInteger(year) && year > 1900) out.birthYear = year;
    if (p.height_cm != null && Number.isFinite(Number(p.height_cm))) out.heightCm = Number(p.height_cm);
    const activity = p.activity_level === 'very_active' ? 'active' : p.activity_level;
    if (isActivity(activity)) choices.activity = activity;
    if (isExperience(p.experience_level)) out.experience = p.experience_level;
  }
  if (src.weightKg != null && Number.isFinite(src.weightKg)) out.weightKg = Math.round(src.weightKg * 10) / 10;
  if (src.goal && isGoal(src.goal.goal_type)) {
    choices.goal = src.goal.goal_type;
    if (src.goal.goal_type !== 'maintain' && isPace(src.goal.pace)) choices.pace = src.goal.pace;
    if (src.goal.target_weight_kg != null) out.targetWeightKg = Number(src.goal.target_weight_kg);
    if (src.goal.target_date && /^\d{4}-\d{2}-\d{2}$/.test(src.goal.target_date)) out.targetDate = src.goal.target_date;
  }
  if (src.coach && isStrictness(src.coach.strictness)) {
    choices.coach = src.coach.strictness;
    out.freeDaysPerWeek = src.coach.free_days_per_week;
  }
  out.choices = choices;
  return out;
}
