import { health, nutrition, time, type workout } from '@aurafit/core';

import { plannedWeekSessions, type PlannedProgram } from '@/features/energy/energyRows';

/**
 * Detailed plan page (NUT-17 FR-7, PlanV2 board) – pure helpers around core `planSummary`: the
 * sources behind every number, the "very active day" examples, the account's plan input and the
 * weight chart geometry. No React, no I/O (tested in __tests__).
 */

/** The 14 sources of the page, numbered in this order ([1] … [14]). Titles are citations, not UI copy. */
export const SOURCES = [
  { key: 'mifflin', title: 'Mifflin MD, St Jeor ST. Am J Clin Nutr 1990', url: 'https://pubmed.ncbi.nlm.nih.gov/2305711/' },
  { key: 'frankenfield', title: 'Frankenfield D, et al. J Am Diet Assoc 2005', url: 'https://pubmed.ncbi.nlm.nih.gov/15883556/' },
  { key: 'fao', title: 'FAO/WHO/UNU 2004. Human energy requirements', url: 'https://www.fao.org/4/y5686e/y5686e07.htm' },
  { key: 'hall', title: 'Hall KD, et al. Lancet 2011', url: 'https://pubmed.ncbi.nlm.nih.gov/21872751/' },
  { key: 'helms', title: 'Helms ER, et al. JISSN 2014', url: 'https://pubmed.ncbi.nlm.nih.gov/24864135' },
  { key: 'garthe', title: 'Garthe I, et al. IJSNEM 2011', url: 'https://www.pubmed.gov/21896944/' },
  { key: 'morton', title: 'Morton RW, et al. Br J Sports Med 2018', url: 'https://pubmed.ncbi.nlm.nih.gov/28698222/' },
  { key: 'jager', title: 'Jäger R, et al. ISSN Position Stand 2017', url: 'https://pubmed.ncbi.nlm.nih.gov/28642676/' },
  { key: 'iom', title: 'Institute of Medicine. DRI 2005', url: 'https://nap.nationalacademies.org/catalog/10490' },
  {
    key: 'who',
    title: 'WHO 2015. Guideline: sugars intake',
    url: 'https://www.who.int/news/item/04-03-2015-who-calls-on-countries-to-reduce-sugars-intake-among-adults-and-children',
  },
  {
    key: 'nhlbi',
    title: 'NHLBI – Low-calorie diets',
    url: 'https://webarchive.library.unt.edu/eot2008/20080920160643/http:/www.nhlbi.nih.gov/guidelines/obesity/e_txtbk/methtri/32211.htm',
  },
  { key: 'byrne', title: 'Byrne NM, et al. Int J Obes 2018 (MATADOR)', url: 'https://pmc.ncbi.nlm.nih.gov/articles/PMC5803575' },
  {
    key: 'devices',
    title: 'Shcherbina A, et al. J Pers Med 2017 · Careau V, et al. Curr Biol 2021',
    url: 'https://pubmed.ncbi.nlm.nih.gov/28538708/',
  },
  { key: 'hacker', title: 'The Hacker’s Diet', url: 'https://fourmilab.ch/hackdiet/www/subsection1_4_1_0_8.html' },
] as const;

export type SourceKey = (typeof SOURCES)[number]['key'];

/** 1-based number of a source, as shown in "[n]". */
export function sourceNumber(key: SourceKey): number {
  return SOURCES.findIndex((s) => s.key === key) + 1;
}

// ---------------------------------------------------------------------------------------------
// "Ngày vận động nhiều" (HLT-08 proposal shown on the plan page)

export const ACTIVITY_EXAMPLES = [
  { key: 'gym', activity: 'gym', durationMin: 60, distanceM: null },
  { key: 'run10', activity: 'run', durationMin: 60, distanceM: 10_000 },
  { key: 'cycle20', activity: 'cycle', durationMin: 67, distanceM: 20_000 },
  { key: 'cycle60', activity: 'cycle', durationMin: 180, distanceM: 60_000 },
] as const;
export type ActivityExampleKey = (typeof ACTIVITY_EXAMPLES)[number]['key'];

export type ActivityDay = { key: ActivityExampleKey; burnKcal: number; bonusKcal: number; capped: boolean };

/** The planned training week the usual day comes from: the active program, else the survey answer. */
export type PlanTraining = { program: PlannedProgram | null; survey: workout.SurveyTraining | null };

/**
 * Net active kcal (resting burn removed) and the day's bonus for each example, against the user's
 * own usual day: the planned week of `plannedWeekSessions` (the same fallback Today and Train use,
 * HLT-08 BR-5) through core `plannedUsualKcal`; `activityBonus` per example. Persona 74 kg, BMR
 * 1,680 lifting 4 × 60 min: weights 0 · run 10 km +300 · cycle 20 km +190 · cycle 60 km +500.
 * `kind` says what the planned week is (weights, cardio / sports, or nothing planned).
 */
export function activityDays(
  body: { weightKg: number; bmrKcal: number; age: number | null },
  training: PlanTraining,
): {
  usualKcal: number;
  sessions: number;
  kind: 'gym' | 'other' | null;
  days: ActivityDay[];
} {
  const base = { weightKg: body.weightKg, bmrKcal: body.bmrKcal, age: body.age };
  const week = plannedWeekSessions({
    program: training.program,
    survey: training.survey,
    body: { ...base, restHr: null, hrMax: null, activityFactor: null },
  });
  const usualKcal = week.length > 0 ? nutrition.plannedUsualKcal(week) : 0;
  const kind = week.length === 0 ? null : week[0]!.activity === 'gym' ? 'gym' : 'other';
  const days = ACTIVITY_EXAMPLES.map((ex) => {
    const burnKcal = health.sessionEnergy({ ...base, activity: ex.activity, durationMin: ex.durationMin, distanceM: ex.distanceM }).netKcal;
    const bonus = nutrition.activityBonus({ activeKcal: burnKcal, usualKcal });
    return { key: ex.key, burnKcal, bonusKcal: bonus.bonusKcal, capped: bonus.capped };
  });
  return { usualKcal, sessions: week.length, kind, days };
}

// ---------------------------------------------------------------------------------------------
// The account's plan (Profile → Kế hoạch chi tiết)

const GOALS: readonly nutrition.GoalType[] = ['lose_fat', 'recomp', 'maintain', 'gain_muscle'];
const PACES: readonly nutrition.Pace[] = ['slow', 'medium', 'fast', 'hard', 'auto'];
const ACTIVITIES: readonly nutrition.ActivityLevel[] = ['sedentary', 'light', 'moderate', 'active', 'very_active'];
const EXPERIENCES: readonly nutrition.ExperienceLevel[] = ['beginner', 'intermediate', 'advanced'];
const isOneOf = <T extends string>(list: readonly T[], v: unknown): v is T => list.includes(v as T);
const LOCAL_DATE = /^\d{4}-\d{2}-\d{2}$/;

export type AccountPlanSource = {
  profile: {
    sex: string | null;
    birth_date: string | null;
    height_cm: number | null;
    activity_level: string | null;
    experience_level: string | null;
    body_fat_pct: number | null;
  } | null;
  weightKg: number | null;
  goal: { goal_type: string; pace: string; target_weight_kg: number | null; target_date?: string | null } | null;
  /**
   * Current `nutrition_targets` row: its TDEE, kcal and whether that TDEE was measured (an accepted
   * proposal, or a plan applied on top of one) rather than the formula at sign-up.
   */
  targets: { tdee_kcal: number | null; kcal: number; adaptive: boolean } | null;
};

/**
 * Plan input from what the account has saved (null when something the formula needs is missing):
 * a measured (adaptive) TDEE stays, otherwise the formula runs on the latest weight; pace and goal
 * come from the goal row unless the page compares another pace.
 */
export function accountPlanInput(src: AccountPlanSource, today: string, paceOverride?: nutrition.Pace): nutrition.PlanInput | null {
  const p = src.profile;
  const g = src.goal;
  if (!p || !g || src.weightKg == null || !(src.weightKg > 0)) return null;
  if ((p.sex !== 'male' && p.sex !== 'female') || !p.birth_date || p.height_cm == null) return null;
  if (!isOneOf(ACTIVITIES, p.activity_level) || !isOneOf(GOALS, g.goal_type)) return null;
  const pace = paceOverride ?? (isOneOf(PACES, g.pace) ? g.pace : 'medium');
  const target = g.goal_type === 'maintain' || g.target_weight_kg == null ? null : Number(g.target_weight_kg);
  const input: nutrition.PlanInput = {
    sex: p.sex,
    ageYears: time.ageOn(p.birth_date, today),
    heightCm: Number(p.height_cm),
    weightKg: src.weightKg,
    activityLevel: p.activity_level,
    goal: g.goal_type,
    pace,
    experience: isOneOf(EXPERIENCES, p.experience_level) ? p.experience_level : null,
    bodyFatPct: p.body_fat_pct == null ? null : Number(p.body_fat_pct),
    tdeeKcal: src.targets?.adaptive ? (src.targets.tdee_kcal ?? null) : null,
    startDate: today,
    targetWeightKg: target != null && Number.isFinite(target) ? target : null,
    targetDate: g.target_date && LOCAL_DATE.test(g.target_date) && g.target_date > today ? g.target_date : null,
  };
  return nutrition.validateBodyProfile(input).length === 0 ? input : null;
}

// ---------------------------------------------------------------------------------------------
// Weight chart (FR-7: expected weight with the ETA range band and the deadline line)

export type ChartPoint = { x: number; y: number };

export type ChartModel = {
  line: ChartPoint[];
  /** Polygon of the ETA range (×0.9 … ×1.25), empty without an ETA. */
  band: ChartPoint[];
  yStart: number;
  yTarget: number | null;
  xDeadline: number | null;
  /** End of the line at the target (ETA), null without one. */
  eta: ChartPoint | null;
  /** Week ticks ("T4", "T8"…), at most 5. */
  ticks: { x: number; week: number }[];
};

/**
 * Chart geometry in pixels for a `width` × `height` box with `pad` around the plot. The band joins
 * the early (×0.9) and late (×1.25) paths to the target; both start at today's weight.
 */
export function chartModel(
  plan: nutrition.PlanSummary,
  input: { weightKg: number; targetWeightKg: number | null },
  box: { width: number; height: number; padX: number; padTop: number; padBottom: number },
): ChartModel {
  const { points, spanDays } = nutrition.planWeightPath(plan, input, 24);
  const target = plan.goal === 'maintain' ? null : input.targetWeightKg;
  const kgs = points.map((p) => p.kg).concat(target ?? input.weightKg);
  const hi = Math.max(...kgs) + 0.5;
  const lo = Math.min(...kgs) - 0.5;
  const x0 = box.padX;
  const x1 = box.width - box.padX;
  const y0 = box.padTop;
  const y1 = box.height - box.padBottom;
  const xs = (day: number) => x0 + ((x1 - x0) * day) / spanDays;
  const ys = (kg: number) => y0 + ((y1 - y0) * (hi - kg)) / (hi - lo || 1);
  const line = points.map((p) => ({ x: xs(p.day), y: ys(p.kg) }));

  let band: ChartPoint[] = [];
  let eta: ChartPoint | null = null;
  if (target != null && plan.etaRange && plan.days != null) {
    const yT = ys(target);
    const start = { x: xs(0), y: ys(input.weightKg) };
    band = [start, { x: xs(plan.etaRange.earlyDays), y: yT }, { x: xs(plan.etaRange.lateDays), y: yT }];
    eta = { x: xs(plan.days), y: yT };
  }
  const weeks = spanDays / 7;
  const step = Math.max(1, Math.ceil(weeks / 5 / 2) * 2);
  const ticks: { x: number; week: number }[] = [];
  for (let w = step; w < weeks - 0.5 && ticks.length < 5; w += step) ticks.push({ x: xs(w * 7), week: w });
  return {
    line,
    band,
    yStart: ys(input.weightKg),
    yTarget: target == null ? null : ys(target),
    xDeadline: plan.deadline ? xs(plan.deadline.days) : null,
    eta,
    ticks,
  };
}
