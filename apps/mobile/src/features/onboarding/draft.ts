import { coach, nutrition, time } from '@aurafit/core';

import {
  SURVEY_SECTIONS,
  visibleQuestions,
  type ResolvedQuestion,
  type SurveySection,
  type VisibilityAnswers,
} from '@/features/appConfig/survey';

/**
 * Entry survey v2 (OnbMap.dc.html) – the answers draft and the pure rules around it: which
 * questions are answered, where to resume, progress per section, target-weight limits, pace
 * hints and the targets computed from the answers. No React, no I/O (tested in __tests__).
 */

export type SurveyMode = 'onboarding' | 'redo';

/** Activity levels offered in the survey (very_active stays reachable from settings). */
export const ONBOARDING_ACTIVITIES = ['sedentary', 'light', 'moderate', 'active'] as const;
export type OnboardingActivity = (typeof ONBOARDING_ACTIVITIES)[number];
export const GOALS: readonly nutrition.GoalType[] = ['lose_fat', 'recomp', 'maintain', 'gain_muscle'];
export const PACES: readonly nutrition.Pace[] = ['slow', 'medium', 'fast', 'hard', 'auto'];
/** Weight-training experience asked with "Giảm mỡ, tăng cơ" (NUT-18): Mới tập · Tập lại · Trên 1 năm. */
export const EXPERIENCES: readonly nutrition.ExperienceLevel[] = ['beginner', 'intermediate', 'advanced'];
/** Deadline chips of the target question (NUT-17 FR-3): none, 1/2/3/6 months, own date. */
export const DEADLINE_CHOICES = ['none', '1', '2', '3', '6', 'custom'] as const;
export type DeadlineChoice = (typeof DEADLINE_CHOICES)[number];
/** "Chọn ngày": weeks from today the stepper allows, and where it starts (about 3.5 months). */
export const DEADLINE_WEEKS = { min: 2, max: 104, initial: 15 } as const;
export const STRICTNESS_LEVELS: readonly coach.Strictness[] = ['gentle', 'standard', 'hardcore'];
/** Training option that excludes the others ("Chưa tập"). */
export const NO_TRAINING = 'none';
export const FREE_DAYS_MAX = 3;
/** Survey limits (Q5): same as core `validateBodyProfile`. */
export const HEIGHT_RANGE = { min: 100, max: 250 } as const;
export const WEIGHT_RANGE = { min: 25, max: 350 } as const;
export const AGE_RANGE = { min: 13, max: 100 } as const;
/** WHO healthy BMI range – the target weight never goes below 18.5. */
export const HEALTHY_BMI = { min: 18.5, max: 24.9 } as const;
/** A muscle-gain target at most this share above the current weight (a farther goal: set it again later). */
export const GAIN_TARGET_MAX_SHARE = 1.25;

/** Choice answers: `single` → option key, `multi` / training kinds → option keys in pick order. */
export type ChoiceValue = string | string[];

export type SurveyDraft = {
  mode: SurveyMode;
  /** Redo only: the account the draft belongs to. */
  userId: string | null;
  choices: Record<string, ChoiceValue>;
  sex: nutrition.Sex | null;
  birthYear: number | null;
  heightCm: number | null;
  weightKg: number | null;
  targetWeightKg: number | null;
  /** "Chưa có con số, bỏ qua" on the target question. */
  targetSkipped: boolean;
  /** Weight-training experience (goal "recomp" only), `profiles.experience_level`. */
  experience: nutrition.ExperienceLevel | null;
  /** Deadline for the target weight (`goals.target_date`), null = "Không vội". */
  targetDate: string | null;
  /** ISO weekdays 1 (Mon) … 7 (Sun). */
  trainingDays: number[];
  freeDaysPerWeek: number | null;
  /** Question keys confirmed with "Continue" (the resume point is the first one missing). */
  done: string[];
  /**
   * A sign-in was started from the save screen: save the plan as soon as the account is signed in.
   * Persisted, so it survives the full-page Google redirect on the web.
   */
  pendingSave: boolean;
};

export function emptyDraft(mode: SurveyMode = 'onboarding', userId: string | null = null): SurveyDraft {
  return {
    mode,
    userId,
    choices: {},
    sex: null,
    birthYear: null,
    heightCm: null,
    weightKg: null,
    targetWeightKg: null,
    targetSkipped: false,
    experience: null,
    targetDate: null,
    trainingDays: [],
    freeDaysPerWeek: null,
    done: [],
    pendingSave: false,
  };
}

// ---------------------------------------------------------------------------------------------
// Small accessors

export const isGoal = (v: unknown): v is nutrition.GoalType => GOALS.includes(v as nutrition.GoalType);
export const isPace = (v: unknown): v is nutrition.Pace => PACES.includes(v as nutrition.Pace);
export const isStrictness = (v: unknown): v is coach.Strictness => STRICTNESS_LEVELS.includes(v as coach.Strictness);
export const isActivity = (v: unknown): v is OnboardingActivity =>
  (ONBOARDING_ACTIVITIES as readonly string[]).includes(v as string);
export const isSex = (v: unknown): v is nutrition.Sex => v === 'male' || v === 'female';
export const isExperience = (v: unknown): v is nutrition.ExperienceLevel =>
  EXPERIENCES.includes(v as nutrition.ExperienceLevel);

/** Single-choice answer (or null). */
export function choiceOf(d: Pick<SurveyDraft, 'choices'>, key: string): string | null {
  const v = d.choices[key];
  return typeof v === 'string' ? v : null;
}

/** Multi-choice answer in pick order (empty when none). */
export function choicesOf(d: Pick<SurveyDraft, 'choices'>, key: string): string[] {
  const v = d.choices[key];
  return Array.isArray(v) ? v : [];
}

export function visibilityOf(d: Pick<SurveyDraft, 'choices'>): VisibilityAnswers {
  return { goal: choiceOf(d, 'goal'), focus: choicesOf(d, 'focus') };
}

export function visibleFor(all: readonly ResolvedQuestion[], d: Pick<SurveyDraft, 'choices'>): ResolvedQuestion[] {
  return visibleQuestions(all, visibilityOf(d));
}

/** The draft's goal, null until answered. */
export function goalOf(d: Pick<SurveyDraft, 'choices'>): nutrition.GoalType | null {
  const g = choiceOf(d, 'goal');
  return isGoal(g) ? g : null;
}

const roundHalf = (x: number) => Math.round(x * 2) / 2;
const round1 = (x: number) => Math.round(x * 10) / 10;

/** Birth year → `profiles.birth_date` (mid-year, the survey only asks the year). */
export function birthDateFromYear(year: number): string {
  return time.makeLocalDate(year, 7, 1);
}

export function ageFromYear(year: number, today: string): number {
  return time.ageOn(birthDateFromYear(year), today);
}

export function yearOf(today: string): number {
  return Number(today.slice(0, 4));
}

/** Birth years the picker allows (age 13–100 this year). */
export function birthYearRange(today: string): { min: number; max: number } {
  const y = yearOf(today);
  return { min: y - AGE_RANGE.max, max: y - AGE_RANGE.min };
}

/** Pre-selected values shown before the user changes them (not answers until "Continue"). */
export function defaultBirthYear(today: string): number {
  return yearOf(today) - 27;
}

export function defaultSize(sex: nutrition.Sex | null): { heightCm: number; weightKg: number } {
  return sex === 'female' ? { heightCm: 158, weightKg: 52 } : { heightCm: 170, weightKg: 65 };
}

/** Pre-selected options ("Đề xuất") of choice questions. */
export const RECOMMENDED: Readonly<Record<string, string>> = { pace: 'medium', coach: 'standard' };

/**
 * Values a question shows before the user touches it (written into the draft when the question
 * opens, so validation and "Continue" work on what is on screen). Null when nothing is missing.
 */
export function defaultsFor(q: ResolvedQuestion, d: SurveyDraft, today: string): Partial<SurveyDraft> | null {
  switch (q.kind) {
    case 'about':
      return d.birthYear == null ? { birthYear: defaultBirthYear(today) } : null;
    case 'size': {
      if (d.heightCm != null && d.weightKg != null) return null;
      const def = defaultSize(d.sex);
      return { heightCm: d.heightCm ?? def.heightCm, weightKg: d.weightKg ?? def.weightKg };
    }
    case 'number': {
      const goal = goalOf(d);
      if (d.targetWeightKg != null || !goal || goal === 'maintain' || d.weightKg == null || d.heightCm == null) return null;
      return { targetWeightKg: defaultTargetKg(goal, d.weightKg, d.heightCm) };
    }
    case 'single':
    case 'coach': {
      const rec = RECOMMENDED[q.key];
      const patch: Partial<SurveyDraft> = {};
      if (rec && choiceOf(d, q.key) == null && q.options.some((o) => o.key === rec)) {
        patch.choices = { ...d.choices, [q.key]: rec };
      }
      if (q.kind === 'coach' && d.freeDaysPerWeek == null) {
        const s = choiceOf({ choices: patch.choices ?? d.choices }, q.key);
        patch.freeDaysPerWeek = coach.rulesFor(isStrictness(s) ? s : 'standard').defaultFreeDaysPerWeek;
      }
      return Object.keys(patch).length ? patch : null;
    }
    default:
      return null;
  }
}

// ---------------------------------------------------------------------------------------------
// Target weight (Q6)

export type TargetIssue = 'below_healthy' | 'not_lower' | 'not_higher' | 'too_far' | 'out_of_range';

export type TargetCheck = {
  ok: boolean;
  issue: TargetIssue | null;
  /** Lowest / highest target the stepper allows for this goal. */
  minKg: number;
  maxKg: number;
  /** Weight at BMI 18.5 for this height, rounded up to 0.5 kg. */
  minHealthyKg: number;
  bmiNow: number;
  bmiTarget: number;
  diffKg: number;
  /** |diff| as % of the current weight. */
  diffPct: number;
};

export function minHealthyWeightKg(heightCm: number): number {
  const m = heightCm / 100;
  return Math.ceil(HEALTHY_BMI.min * m * m * 2) / 2;
}

/**
 * Q6 rules: losing → below the current weight but never under BMI 18.5; gaining → above it, at
 * most +25 %; always inside the app's 25–350 kg range.
 */
export function checkTargetWeight(input: {
  goal: nutrition.GoalType;
  weightKg: number;
  heightCm: number;
  targetKg: number;
}): TargetCheck {
  const { goal, weightKg, heightCm, targetKg } = input;
  const minHealthyKg = minHealthyWeightKg(heightCm);
  const lose = nutrition.isLossGoal(goal);
  const minKg = lose ? Math.max(WEIGHT_RANGE.min, minHealthyKg) : roundHalf(weightKg + 0.5);
  const maxKg = lose
    ? Math.max(minKg, roundHalf(weightKg - 0.5))
    : Math.min(WEIGHT_RANGE.max, roundHalf(weightKg * GAIN_TARGET_MAX_SHARE));
  const diffKg = round1(targetKg - weightKg);
  let issue: TargetIssue | null = null;
  if (!Number.isFinite(targetKg) || targetKg < WEIGHT_RANGE.min || targetKg > WEIGHT_RANGE.max) issue = 'out_of_range';
  else if (lose && targetKg >= weightKg) issue = 'not_lower';
  else if (lose && targetKg < minHealthyKg) issue = 'below_healthy';
  else if (!lose && targetKg <= weightKg) issue = 'not_higher';
  else if (!lose && targetKg > maxKg) issue = 'too_far';
  return {
    ok: issue === null,
    issue,
    minKg,
    maxKg,
    minHealthyKg,
    bmiNow: round1(nutrition.bmiOf(weightKg, heightCm)),
    bmiTarget: Number.isFinite(targetKg) ? round1(nutrition.bmiOf(targetKg, heightCm)) : 0,
    diffKg,
    diffPct: weightKg > 0 ? round1((Math.abs(diffKg) / weightKg) * 100) : 0,
  };
}

/**
 * Deadline chip shown for the draft's `targetDate`: a preset when it is exactly 1/2/3/6 months
 * from today, otherwise "Chọn ngày".
 */
export function deadlineChoiceOf(d: Pick<SurveyDraft, 'targetDate'>, today: string): DeadlineChoice {
  if (!d.targetDate) return 'none';
  for (const m of nutrition.DEADLINE_PRESET_MONTHS) {
    if (nutrition.deadlineFromMonths(today, m) === d.targetDate) return String(m) as DeadlineChoice;
  }
  return 'custom';
}

/** `targetDate` for a chip ("custom" starts at {@link DEADLINE_WEEKS}.initial weeks). */
export function deadlineForChoice(choice: DeadlineChoice, today: string): string | null {
  if (choice === 'none') return null;
  if (choice === 'custom') return time.addDays(today, DEADLINE_WEEKS.initial * 7);
  return nutrition.deadlineFromMonths(today, Number(choice));
}

/** A deadline must be at least 2 weeks and at most 2 years away. */
export function deadlineIssue(targetDate: string | null, today: string): 'too_soon' | 'too_far' | null {
  if (!targetDate) return null;
  const days = time.diffDays(today, targetDate);
  if (!(days >= DEADLINE_WEEKS.min * 7)) return 'too_soon';
  if (days > DEADLINE_WEEKS.max * 7) return 'too_far';
  return null;
}

/** Suggested target: −5 kg when losing (not under BMI 18.5), +3 kg when gaining. */
export function defaultTargetKg(goal: nutrition.GoalType, weightKg: number, heightCm: number): number {
  if (goal === 'gain_muscle') return roundHalf(weightKg + 3);
  return Math.max(minHealthyWeightKg(heightCm), roundHalf(weightKg - 5));
}

// ---------------------------------------------------------------------------------------------
// Answered / resume / progress

function validOption(q: ResolvedQuestion, key: string | null): boolean {
  return !!key && q.options.some((o) => o.key === key);
}

/** Training kinds answer is valid: "none" alone, or ≥ 1 kind plus ≥ 1 day. */
export function trainingValid(q: ResolvedQuestion, kinds: readonly string[], days: readonly number[]): boolean {
  if (kinds.length === 0 || !kinds.every((k) => validOption(q, k))) return false;
  if (kinds.includes(NO_TRAINING)) return kinds.length === 1;
  if (q.maxPick && kinds.length > q.maxPick) return false;
  return days.length > 0 && days.every((d) => Number.isInteger(d) && d >= 1 && d <= 7);
}

export function bodyIssues(d: SurveyDraft, today: string): nutrition.BodyProfileIssue[] {
  return nutrition.validateBodyProfile({
    sex: d.sex,
    ageYears: d.birthYear == null ? Number.NaN : ageFromYear(d.birthYear, today),
    heightCm: d.heightCm ?? Number.NaN,
    weightKg: d.weightKg ?? Number.NaN,
  });
}

/** The value part of a question is valid (ignores whether "Continue" was pressed). */
export function isValueValid(q: ResolvedQuestion, d: SurveyDraft, today: string): boolean {
  switch (q.kind) {
    case 'single': {
      const value = choiceOf(d, q.key);
      if (!validOption(q, value)) return false;
      if (q.key === 'goal' && value === 'recomp') return isExperience(d.experience);
      if (q.key === 'pace' && value === 'hard') return hardAvailable(d);
      return true;
    }
    case 'multi': {
      const picks = choicesOf(d, q.key);
      return picks.length > 0 && picks.length <= (q.maxPick ?? picks.length) && picks.every((k) => validOption(q, k));
    }
    case 'about':
      return isSex(d.sex) && !bodyIssues(d, today).includes('age_out_of_range');
    case 'size': {
      const issues = bodyIssues(d, today);
      return !issues.includes('height_out_of_range') && !issues.includes('weight_out_of_range');
    }
    case 'number': {
      if (d.targetSkipped) return true;
      const goal = goalOf(d);
      if (!goal || goal === 'maintain' || d.targetWeightKg == null || d.weightKg == null || d.heightCm == null) return false;
      return (
        checkTargetWeight({ goal, weightKg: d.weightKg, heightCm: d.heightCm, targetKg: d.targetWeightKg }).ok &&
        deadlineIssue(d.targetDate, today) === null
      );
    }
    case 'training':
      return trainingValid(q, choicesOf(d, q.key), d.trainingDays);
    case 'coach':
      return validOption(q, choiceOf(d, q.key));
  }
}

export function isAnswered(q: ResolvedQuestion, d: SurveyDraft, today: string): boolean {
  return d.done.includes(q.key) && isValueValid(q, d, today);
}

/** First visible question still to answer, or null when the survey is complete. */
export function firstUnanswered(all: readonly ResolvedQuestion[], d: SurveyDraft, today: string): ResolvedQuestion | null {
  return visibleFor(all, d).find((q) => !isAnswered(q, d, today)) ?? null;
}

export function isSurveyComplete(all: readonly ResolvedQuestion[], d: SurveyDraft, today: string): boolean {
  return firstUnanswered(all, d, today) === null && surveyTargets(all, d, today).result !== null;
}

/** Where `/survey` sends the user: the first open question, or the save screen. */
export type SurveyHref = `/survey/${string}`;

export function resumeHref(all: readonly ResolvedQuestion[], d: SurveyDraft, today: string): SurveyHref {
  const next = firstUnanswered(all, d, today);
  if (next) return `/survey/${next.key}`;
  return isSurveyComplete(all, d, today) ? '/survey/save' : `/survey/${visibleFor(all, d)[0]?.key ?? ''}`;
}

/** Neighbours of a question in the visible order (null at the ends). */
export function neighbours(
  all: readonly ResolvedQuestion[],
  d: Pick<SurveyDraft, 'choices'>,
  key: string
): { prev: string | null; next: string | null; index: number; total: number } {
  const list = visibleFor(all, d);
  const index = list.findIndex((q) => q.key === key);
  return {
    prev: index > 0 ? (list[index - 1]?.key ?? null) : null,
    next: index >= 0 ? (list[index + 1]?.key ?? null) : null,
    index,
    total: list.length,
  };
}

export type SectionProgress = { section: SurveySection; count: number; filled: number; current: boolean };

/**
 * Progress bar parts (OnbMap: "Thanh tiến độ chia 4 phần"): visible questions per section, how
 * many are reached (the current one included) and which section is current. Empty sections drop out.
 */
export function sectionProgress(visible: readonly ResolvedQuestion[], currentKey: string): SectionProgress[] {
  const index = visible.findIndex((q) => q.key === currentKey);
  const current = visible[index]?.section;
  return SURVEY_SECTIONS.map((section) => {
    const items = visible.map((q, i) => ({ q, i })).filter((x) => x.q.section === section);
    return {
      section,
      count: items.length,
      filled: index < 0 ? 0 : items.filter((x) => x.i <= index).length,
      current: section === current,
    };
  }).filter((s) => s.count > 0);
}

// ---------------------------------------------------------------------------------------------
// Effective values (questions an admin turned off fall back to defaults)

const isVisible = (visible: readonly ResolvedQuestion[], key: string) => visible.some((q) => q.key === key);

/** `goals.pace`: `medium` when maintaining, when the pace question is off or not answered. */
export function effectivePace(visible: readonly ResolvedQuestion[], d: SurveyDraft): nutrition.Pace {
  if (goalOf(d) === 'maintain' || !isVisible(visible, 'pace')) return 'medium';
  const p = choiceOf(d, 'pace');
  if (p === 'hard' && !hardAvailable(d)) return 'fast';
  return isPace(p) ? p : 'medium';
}

/** "Cấp tốc" is open for this goal and body (NUT-17 BR-5: fat loss, BMI ≥ 23). */
export function hardAvailable(d: Pick<SurveyDraft, 'choices' | 'weightKg' | 'heightCm'>): boolean {
  const goal = goalOf(d);
  if (!goal || d.weightKg == null || d.heightCm == null) return false;
  return nutrition.hardPaceAllowed({ goal, weightKg: d.weightKg, heightCm: d.heightCm });
}

/** `profiles.experience_level` from the survey: only asked (and kept) with "Giảm mỡ, tăng cơ". */
export function effectiveExperience(d: SurveyDraft): nutrition.ExperienceLevel | null {
  return goalOf(d) === 'recomp' && isExperience(d.experience) ? d.experience : null;
}

export function effectiveStrictness(visible: readonly ResolvedQuestion[], d: SurveyDraft): coach.Strictness {
  const s = choiceOf(d, 'coach');
  return isVisible(visible, 'coach') && isStrictness(s) ? s : 'standard';
}

export function effectiveFreeDays(visible: readonly ResolvedQuestion[], d: SurveyDraft): number {
  const strictness = effectiveStrictness(visible, d);
  const fallback = coach.rulesFor(strictness).defaultFreeDaysPerWeek;
  if (!isVisible(visible, 'coach') || d.freeDaysPerWeek == null) return fallback;
  return Math.min(FREE_DAYS_MAX, Math.max(0, Math.round(d.freeDaysPerWeek)));
}

/** `goals.target_weight_kg`: only when the target question was shown, answered and valid. */
export function effectiveTargetKg(visible: readonly ResolvedQuestion[], d: SurveyDraft, today: string): number | null {
  const q = visible.find((x) => x.key === 'target');
  if (!q || d.targetSkipped || d.targetWeightKg == null || !isValueValid(q, d, today)) return null;
  return round1(d.targetWeightKg);
}

/** `goals.target_date`: only with a saved target and a valid deadline. */
export function effectiveTargetDate(visible: readonly ResolvedQuestion[], d: SurveyDraft, today: string): string | null {
  if (effectiveTargetKg(visible, d, today) == null || !d.targetDate) return null;
  return deadlineIssue(d.targetDate, today) === null ? d.targetDate : null;
}

/** Calorie/macro targets from the answers (null + issues when the body data is missing or invalid). */
export function surveyTargets(
  all: readonly ResolvedQuestion[],
  d: SurveyDraft,
  today: string,
  paceOverride?: nutrition.Pace
): { issues: nutrition.BodyProfileIssue[]; result: nutrition.TargetsResult | null } {
  const goal = goalOf(d);
  const activity = choiceOf(d, 'activity');
  const issues = bodyIssues(d, today);
  if (issues.length > 0 || !goal || !isActivity(activity) || !isSex(d.sex) || d.birthYear == null) {
    return { issues, result: null };
  }
  const visible = visibleFor(all, d);
  const result = nutrition.computeTargets({
    sex: d.sex,
    ageYears: ageFromYear(d.birthYear, today),
    heightCm: d.heightCm!,
    weightKg: d.weightKg!,
    activityLevel: activity,
    goal,
    pace: paceOverride ?? effectivePace(visible, d),
    experience: effectiveExperience(d),
  });
  return { issues, result };
}

/**
 * Plan inputs from the answers (NUT-17: targets + target weight + deadline), null while the body
 * data is missing or invalid. `paceOverride` compares paces on the pace question.
 */
export function surveyPlanInput(
  all: readonly ResolvedQuestion[],
  d: SurveyDraft,
  today: string,
  paceOverride?: nutrition.Pace
): nutrition.PlanInput | null {
  const goal = goalOf(d);
  const activity = choiceOf(d, 'activity');
  if (bodyIssues(d, today).length > 0 || !goal || !isActivity(activity) || !isSex(d.sex) || d.birthYear == null) return null;
  const visible = visibleFor(all, d);
  return {
    sex: d.sex,
    ageYears: ageFromYear(d.birthYear, today),
    heightCm: d.heightCm!,
    weightKg: d.weightKg!,
    activityLevel: activity,
    goal,
    pace: paceOverride ?? effectivePace(visible, d),
    experience: effectiveExperience(d),
    startDate: today,
    targetWeightKg: goal === 'maintain' ? null : effectiveTargetKg(visible, d, today),
    targetDate: effectiveTargetDate(visible, d, today),
  };
}

/** The detailed plan from the answers (pace question, plan page), null like {@link surveyPlanInput}. */
export function surveyPlan(
  all: readonly ResolvedQuestion[],
  d: SurveyDraft,
  today: string,
  paceOverride?: nutrition.Pace
): nutrition.PlanSummary | null {
  const input = surveyPlanInput(all, d, today, paceOverride);
  return input ? nutrition.planSummary(input) : null;
}

// ---------------------------------------------------------------------------------------------
// Deadline (Q6, NUT-17 FR-3)

/** Zone bar scale of the target question: 0 … 1.5 %/week (0.5 · 0.75 · 1 are the zone edges). */
export const DEADLINE_BAR_MAX_PCT = 1.5;

/**
 * Rate the deadline needs (kg and % per week, BR-7 zone) for the target on screen, null without a
 * deadline, a valid target or the body data.
 */
export function deadlineNeed(d: SurveyDraft, today: string): nutrition.RequiredRate | null {
  const goal = goalOf(d);
  if (!goal || goal === 'maintain' || !d.targetDate || d.weightKg == null || d.targetWeightKg == null) return null;
  if (deadlineIssue(d.targetDate, today)) return null;
  return nutrition.requiredRate({
    goal,
    weightKg: d.weightKg,
    targetWeightKg: d.targetWeightKg,
    days: time.diffDays(today, d.targetDate),
  });
}
