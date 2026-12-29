import { isoWeekday, type LocalDate } from '../time';

/** Training answer of the entry survey: what was picked (`gym`, `cardio` …) and on which weekdays (1 = Monday). */
export interface SurveyTraining {
  kinds: string[];
  days: number[];
}

/** `survey_responses.answers` → its training answer, or null. */
export function parseSurveyTraining(answers: unknown): SurveyTraining | null {
  if (typeof answers !== 'object' || answers === null || Array.isArray(answers)) return null;
  const t = (answers as Record<string, unknown>)['training'];
  if (typeof t !== 'object' || t === null || Array.isArray(t)) return null;
  const rec = t as Record<string, unknown>;
  const kinds = Array.isArray(rec['kinds']) ? rec['kinds'].filter((k): k is string => typeof k === 'string') : [];
  const days = Array.isArray(rec['days'])
    ? [...new Set(rec['days'].filter((d): d is number => Number.isInteger(d) && d >= 1 && d <= 7))]
    : [];
  return { kinds, days };
}

/**
 * Is `day` a weights day? A finished weights session makes it one. Else the program's calendar
 * decides; without a program the survey's training days do, when "gym" was picked. The one answer
 * for every screen and for close-day (water target).
 */
export function isTrainingDay(input: {
  day: LocalDate;
  /** A weights session was finished that day. */
  trained: boolean;
  /** `planned`: a session is on the calendar that day. `null` without a program. */
  program: { planned: boolean } | null;
  survey: SurveyTraining | null;
}): boolean {
  if (input.trained) return true;
  if (input.program) return input.program.planned;
  const s = input.survey;
  return !!s && s.kinds.includes('gym') && s.days.includes(isoWeekday(input.day));
}
