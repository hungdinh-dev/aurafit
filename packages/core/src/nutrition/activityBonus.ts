/**
 * Big-activity-day bonus and the day's energy balance (HLT-08 BR-4 → BR-8, PRG-05 BR-1,
 * research 05 §3 and 06 §3–4).
 *
 * - A(d), the day's activity kcal: with a device, its all-day active energy plus manual sessions it
 *   did not record; without one, the sum of the net kcal of the logged sessions.
 * - "Usual day": mean A over the 28 days before today, same source, once ≥ 14 days have data;
 *   before that the device fallback (factor − 1.1) × BMR or the planned week ÷ 7.
 * - Bonus = round10(50 % × max(0, A − usual)); < 50 → 0; capped at 500; off → 0. Only half,
 *   because wrist devices overestimate (27–93 % error, Shcherbina 2017) and the body compensates
 *   ~28 % of extra activity (Careau 2021). It all goes to carbs (÷ 4 kcal/g).
 * - Day energy: expenditure E = TDEE + bonus, target = plan + bonus, deficit = intake − E. TDEE
 *   already holds the usual activity, so it is never added a second time (PRG-05 BR-1).
 * Pure functions, no I/O.
 */
import { sessionEnergy, type SessionEnergyInput } from '../health/cardio';
import { addDays, compareDates, type LocalDate } from '../time';

/** Share of the extra activity given back as food (BR-6, research 06 §4). */
export const ACTIVITY_BONUS_SHARE = 0.5;
/** Bonuses below this are dropped so ordinary days keep their target (BR-6). */
export const ACTIVITY_BONUS_MIN_KCAL = 50;
/** Cap: a 60 km ride is still not a free day (BR-6). */
export const ACTIVITY_BONUS_MAX_KCAL = 500;
/** "Usual day" window and the days with data it needs (BR-5). */
export const USUAL_ACTIVITY_WINDOW_DAYS = 28;
export const USUAL_ACTIVITY_MIN_DAYS = 14;
/**
 * The activity factor also covers the ~10 % thermic effect of food (Westerterp, Nutr Metab 2004),
 * so a factor's built-in active energy is (factor − 1.1) × BMR (BR-5, research 05 §3.1).
 */
export const ACTIVITY_FACTOR_BASE = 1.1;
/** Carbohydrate energy (kcal per g). */
const KCAL_PER_G_CARBS = 4;
const DAYS_PER_WEEK = 7;

const round10 = (x: number): number => Math.round(x / 10) * 10;
const finiteOr0 = (x: number): number => (Number.isFinite(x) ? x : 0);

export interface ActivityBonus {
  /** max(0, active − usual), rounded. */
  excessKcal: number;
  /** round10(50 % × excess), before the minimum and the cap. */
  rawKcal: number;
  /** What the day's target gains: 0, or 50–500. */
  bonusKcal: number;
  /** A bonus was due but under 50 kcal, so it is 0. */
  belowMin: boolean;
  /** The 500 kcal cap applied. */
  capped: boolean;
  /** Extra carbs for the day: round(bonus ÷ 4). */
  carbsG: number;
}

/**
 * Bonus for a big activity day (HLT-08 BR-6): round10(50 % × max(0, active − usual)), dropped
 * below 50 kcal (`belowMin`), capped at 500 (`capped`), 0 when the setting is off (`enabled`
 * false; excess and raw are still reported). Carbs + bonus ÷ 4 (BR-7).
 */
export function activityBonus(input: { activeKcal: number; usualKcal: number; enabled?: boolean }): ActivityBonus {
  const excessKcal = Math.max(0, Math.round(finiteOr0(input.activeKcal) - finiteOr0(input.usualKcal)));
  const rawKcal = round10(ACTIVITY_BONUS_SHARE * excessKcal);
  if (input.enabled === false) {
    return { excessKcal, rawKcal, bonusKcal: 0, belowMin: false, capped: false, carbsG: 0 };
  }
  const capped = rawKcal > ACTIVITY_BONUS_MAX_KCAL;
  const belowMin = rawKcal > 0 && rawKcal < ACTIVITY_BONUS_MIN_KCAL;
  const bonusKcal = capped ? ACTIVITY_BONUS_MAX_KCAL : rawKcal < ACTIVITY_BONUS_MIN_KCAL ? 0 : rawKcal;
  return { excessKcal, rawKcal, bonusKcal, belowMin, capped, carbsG: Math.round(bonusKcal / KCAL_PER_G_CARBS) };
}

export interface UsualActivity {
  usualKcal: number;
  source: 'history' | 'fallback';
  /** Days in the 28-day window that have a value. */
  daysWithData: number;
}

/**
 * "Usual day" (HLT-08 BR-5): mean activity kcal of the 28 days before `today` (today excluded),
 * rounded, when at least 14 of them have data; otherwise `fallbackKcal` (see
 * {@link deviceUsualFallbackKcal} / {@link plannedUsualKcal}). Pass days of one source only
 * (device with device, manual with manual). Days with a non-finite or negative value are
 * ignored; a repeated date keeps its last value.
 */
export function usualActivityKcal(input: {
  days: readonly { date: LocalDate; activeKcal: number }[];
  today: LocalDate;
  fallbackKcal: number;
}): UsualActivity {
  const first = addDays(input.today, -USUAL_ACTIVITY_WINDOW_DAYS);
  const byDate = new Map<LocalDate, number>();
  for (const d of input.days) {
    if (!Number.isFinite(d.activeKcal) || d.activeKcal < 0) continue;
    if (compareDates(d.date, first) < 0 || compareDates(d.date, input.today) >= 0) continue;
    byDate.set(d.date, d.activeKcal);
  }
  const daysWithData = byDate.size;
  if (daysWithData < USUAL_ACTIVITY_MIN_DAYS) {
    return { usualKcal: Math.max(0, Math.round(finiteOr0(input.fallbackKcal))), source: 'fallback', daysWithData };
  }
  const sum = [...byDate.values()].reduce((a, b) => a + b, 0);
  return { usualKcal: Math.round(sum / daysWithData), source: 'history', daysWithData };
}

/**
 * Usual day before 14 days of device data (BR-5): the active energy the onboarding activity
 * factor already assumes, max(0, (factor − 1.1) × BMR), rounded.
 */
export function deviceUsualFallbackKcal(bmrKcal: number, activityFactor: number): number {
  if (!Number.isFinite(bmrKcal) || !Number.isFinite(activityFactor)) return 0;
  return Math.max(0, Math.round((activityFactor - ACTIVITY_FACTOR_BASE) * bmrKcal));
}

/**
 * Usual day before 14 days of manual logs (BR-5): Σ net kcal of the planned weekly sessions ÷ 7,
 * rounded to 10 (research 06 §5: weights 4 × 60 min ⇒ 756 ÷ 7 ⇒ 110).
 * @throws RangeError like {@link sessionEnergy} (BMR / weight not positive).
 */
export function plannedUsualKcal(weeklySessions: readonly SessionEnergyInput[]): number {
  const week = weeklySessions.reduce((sum, s) => sum + sessionEnergy(s).netKcal, 0);
  return round10(week / DAYS_PER_WEEK);
}

/** Minutes since local midnight; `endMin` exclusive. */
export interface TimedSession {
  startMin: number;
  endMin: number;
}

const overlaps = (a: TimedSession, b: TimedSession): boolean => a.startMin < b.endMin && b.startMin < a.endMin;

/**
 * Activity kcal of a day, A(d) (HLT-08 BR-4). With a device (`deviceActiveKcal` not null): its
 * all-day active energy – steps and recorded workouts included – plus manual sessions that do not
 * overlap any device workout. Without a device: Σ net kcal of the manual sessions. Rounded.
 */
export function dayActiveKcal(input: {
  deviceActiveKcal: number | null;
  manualSessions: readonly (TimedSession & { netKcal: number })[];
  deviceSessions: readonly TimedSession[];
}): number {
  const net = (s: { netKcal: number }) => Math.max(0, finiteOr0(s.netKcal));
  if (input.deviceActiveKcal === null || !Number.isFinite(input.deviceActiveKcal)) {
    return Math.round(input.manualSessions.reduce((sum, s) => sum + net(s), 0));
  }
  const extra = input.manualSessions
    .filter((m) => !input.deviceSessions.some((d) => overlaps(m, d)))
    .reduce((sum, s) => sum + net(s), 0);
  return Math.round(Math.max(0, input.deviceActiveKcal) + extra);
}

export interface DayEnergy {
  /** E = TDEE + bonus. */
  expenditureKcal: number;
  /** Plan target + bonus (BR-7). */
  targetKcal: number;
  /** intake − E (negative = deficit); `null` when nothing is logged (PRG-05 BR-3). */
  deficitKcal: number | null;
  /** plan − TDEE (negative for a deficit). */
  planDeficitKcal: number;
  /** deficit − plan deficit (negative = deeper than planned); `null` when not logged. */
  vsPlanKcal: number | null;
}

/**
 * Energy balance of a day (HLT-08 BR-7, BR-8; PRG-05 BR-1, BR-1b, BR-3): expenditure = TDEE +
 * bonus, target = plan + bonus, deficit = intake − expenditure (`null` when not logged), plan
 * deficit = plan − TDEE, vs plan = deficit − plan deficit. Eating the new target keeps the plan
 * deficit. Everyday activity is inside TDEE and never added again.
 */
export function dayEnergy(input: {
  tdeeKcal: number;
  planTargetKcal: number;
  bonusKcal: number;
  intakeKcal: number;
  logged: boolean;
}): DayEnergy {
  const bonus = Math.max(0, finiteOr0(input.bonusKcal));
  const expenditureKcal = Math.round(input.tdeeKcal + bonus);
  const targetKcal = Math.round(input.planTargetKcal + bonus);
  const planDeficitKcal = Math.round(input.planTargetKcal - input.tdeeKcal);
  const deficitKcal = input.logged ? Math.round(input.intakeKcal - expenditureKcal) : null;
  return {
    expenditureKcal,
    targetKcal,
    deficitKcal,
    planDeficitKcal,
    vsPlanKcal: deficitKcal === null ? null : deficitKcal - planDeficitKcal,
  };
}
