import { coach, nutrition } from '@aurafit/core';

import type { ResolvedQuestion } from '@/features/appConfig/survey';

import {
  birthDateFromYear,
  choiceOf,
  choicesOf,
  effectiveExperience,
  effectiveFreeDays,
  effectivePace,
  effectiveStrictness,
  effectiveTargetDate,
  effectiveTargetKg,
  firstUnanswered,
  goalOf,
  isActivity,
  isSex,
  surveyTargets,
  visibleFor,
  type OnboardingActivity,
  type SurveyDraft,
  type SurveyMode,
} from './draft';

/** Default coach voice of a new account (`coach_settings.voice` default). */
export const DEFAULT_VOICE = 'bestie';
/** Default companion of a new account (changed later in the profile). */
export const DEFAULT_CHARACTER = { code: 'kai', name: 'Kai' } as const;

export type FinishInput = {
  draft: SurveyDraft;
  questions: readonly ResolvedQuestion[];
  surveyVersion: number;
  /** `onboarding`: first plan of the account. `redo`: replaces the plan, keeps character / voice. */
  mode: SurveyMode;
  today: string;
  nowIso: string;
  language: 'vi' | 'en';
  timeZone: string;
};

/** Rows written when the plan is saved (user_id added by the caller). */
export type FinishPayload = {
  profile: {
    sex: nutrition.Sex;
    birth_date: string;
    height_cm: number;
    activity_level: OnboardingActivity;
    locale: 'vi' | 'en';
    timezone: string;
    character?: string;
    character_name?: string;
    /** Only when asked ("Giảm mỡ, tăng cơ"). */
    experience_level?: nutrition.ExperienceLevel;
  };
  goal: {
    goal_type: nutrition.GoalType;
    pace: nutrition.Pace;
    target_weight_kg: number | null;
    effective_from: string;
    /** Only with a deadline, so saving without one never depends on the column (NUT-17 migration). */
    target_date?: string;
  };
  weight: { value: number; local_date: string; start_at: string };
  targets: nutrition.NutritionTargets & { explanation: Record<string, unknown> };
  coach: { strictness: coach.Strictness; free_days_per_week: number; voice?: string };
  response: { mode: SurveyMode; survey_version: number; answers: Record<string, unknown> };
};

export type FinishBuild = { ok: true; payload: FinishPayload } | { ok: false; error: 'incomplete' | 'invalid_body_profile' };

/**
 * Every answer of the questions the user was asked, keyed by question key (survey_responses.answers).
 * Choice order is kept (focus = priority order).
 */
export function surveyAnswers(questions: readonly ResolvedQuestion[], d: SurveyDraft): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const q of visibleFor(questions, d)) {
    switch (q.kind) {
      case 'single': {
        const v = choiceOf(d, q.key);
        if (v) out[q.key] = v;
        const experience = q.key === 'goal' ? effectiveExperience(d) : null;
        if (experience) out.experience = experience;
        break;
      }
      case 'multi': {
        const v = choicesOf(d, q.key);
        if (v.length) out[q.key] = v;
        break;
      }
      case 'about':
        out[q.key] = { sex: d.sex, birth_year: d.birthYear };
        break;
      case 'size':
        out[q.key] = { height_cm: d.heightCm, weight_kg: d.weightKg };
        break;
      case 'number':
        out[q.key] = d.targetSkipped
          ? { skipped: true }
          : { target_weight_kg: d.targetWeightKg, ...(d.targetDate ? { target_date: d.targetDate } : null) };
        break;
      case 'training':
        out[q.key] = { kinds: choicesOf(d, q.key), days: [...d.trainingDays].sort((a, b) => a - b) };
        break;
      case 'coach':
        out[q.key] = { strictness: choiceOf(d, q.key), free_days_per_week: d.freeDaysPerWeek };
        break;
    }
  }
  return out;
}

/** Everything the save writes, from the draft (pure: tested). */
export function buildFinishPayload(input: FinishInput): FinishBuild {
  const { draft: d, questions, today } = input;
  if (firstUnanswered(questions, d, today)) return { ok: false, error: 'incomplete' };
  const goal = goalOf(d);
  const activity = choiceOf(d, 'activity');
  if (!goal || !isActivity(activity) || !isSex(d.sex) || d.birthYear == null || d.heightCm == null || d.weightKg == null) {
    return { ok: false, error: 'incomplete' };
  }
  const { result } = surveyTargets(questions, d, today);
  if (!result) return { ok: false, error: 'invalid_body_profile' };

  const visible = visibleFor(questions, d);
  const first = input.mode === 'onboarding';
  const strictness = effectiveStrictness(visible, d);
  const experience = effectiveExperience(d);
  const targetDate = goal === 'maintain' ? null : effectiveTargetDate(visible, d, today);
  return {
    ok: true,
    payload: {
      profile: {
        sex: d.sex,
        birth_date: birthDateFromYear(d.birthYear),
        height_cm: Math.round(d.heightCm),
        activity_level: activity,
        locale: input.language,
        timezone: input.timeZone,
        ...(first ? { character: DEFAULT_CHARACTER.code, character_name: DEFAULT_CHARACTER.name } : null),
        ...(experience ? { experience_level: experience } : null),
      },
      goal: {
        goal_type: goal,
        pace: effectivePace(visible, d),
        target_weight_kg: goal === 'maintain' ? null : effectiveTargetKg(visible, d, today),
        effective_from: today,
        ...(targetDate ? { target_date: targetDate } : null),
      },
      weight: { value: Math.round(d.weightKg * 10) / 10, local_date: today, start_at: input.nowIso },
      targets: { ...result.targets, explanation: { ...result.explanation, origin: 'survey', mode: input.mode } },
      coach: {
        strictness,
        free_days_per_week: effectiveFreeDays(visible, d),
        ...(first ? { voice: DEFAULT_VOICE } : null),
      },
      response: { mode: input.mode, survey_version: input.surveyVersion, answers: surveyAnswers(questions, d) },
    },
  };
}
