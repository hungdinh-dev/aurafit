import { resolveSurvey } from '@/features/appConfig/survey';

import { emptyDraft, visibleFor, type SurveyDraft } from '../draft';

export const TODAY = '2026-12-11';
export const ALL = resolveSurvey(null);

/** A finished survey (lose fat, all built-in questions answered) with optional changes. */
export function completeDraft(patch: Partial<SurveyDraft> = {}): SurveyDraft {
  const d: SurveyDraft = {
    ...emptyDraft(),
    choices: {
      focus: ['nutrition', 'sleep'],
      goal: 'lose_fat',
      obstacle: 'time',
      activity: 'light',
      training: ['gym'],
      pace: 'medium',
      coach: 'gentle',
    },
    sex: 'female',
    birthYear: 1995,
    heightCm: 160,
    weightKg: 62,
    targetWeightKg: 56,
    trainingDays: [1, 3, 5],
    freeDaysPerWeek: 2,
    ...patch,
  };
  return { ...d, done: patch.done ?? visibleFor(ALL, d).map((q) => q.key) };
}

export function question(key: string) {
  const q = ALL.find((x) => x.key === key);
  if (!q) throw new Error(`no question ${key}`);
  return q;
}
