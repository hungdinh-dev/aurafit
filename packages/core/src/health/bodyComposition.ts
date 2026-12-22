/**
 * Body composition reports (HLT-15 · PRG-09): checks on the numbers typed from an InBody / VISBODY
 * sheet, what counts as a real change, and the one-line state of the body.
 *
 * Sources and reasoning: docs/01-discovery/research/07-thanh-phan-co-the.md. The noise limits below
 * are AuraFit's own rule, set at or above the published re-test differences (McLester 2018: body
 * fat 2.1–2.7 points, fat mass 1.5–2.4 kg, fat-free mass 1.6–2.3 kg). They are not a published
 * cut-off. Skeletal muscle rests on one small study, so its limit is the weakest.
 */
import type { Sex } from '../nutrition';
import { addDays, diffDays, type LocalDate } from '../time';

/** The five numbers every sheet prints. */
export type BodyMainKey = 'weightKg' | 'fatKg' | 'fatPct' | 'leanKg' | 'muscleKg';
export const BODY_MAIN_KEYS: readonly BodyMainKey[] = ['weightKg', 'fatKg', 'fatPct', 'leanKg', 'muscleKg'];
/** `leanKg` = fat-free mass; `muscleKg` = skeletal muscle mass (SMM), never "soft lean mass". */
export type BodyMain = Record<BodyMainKey, number | null>;

/** Rounding slack between numbers printed on one sheet (AuraFit's own rule, checked on two sheets). */
export const SHEET_TOLERANCE = { kg: 0.3, pct: 0.3 } as const;

/** Smallest change shown as "clear" (AuraFit's own rule, see the file header). */
export const BODY_NOISE = { fatKg: 2.5, fatPct: 3, leanKg: 2.5, muscleKg: 1.5, visceralLevel: 2, waistCm: 2 } as const;
export type BodyNoiseKey = keyof typeof BODY_NOISE;

/** Weeks between two reports worth comparing (AuraFit's own rule; InBody suggests 2–4 weeks). */
export const REMEASURE_DAYS = 28;

/** A new report this far from the previous one on the same device is probably a typo. */
export const ODD_MUSCLE_KG = 3;

const round1 = (v: number) => Math.round(v * 10) / 10;
/** Compares decimals typed with one digit: 2.5 must reach the 2.5 limit. */
const atLeast = (v: number, limit: number) => v >= limit - 1e-9;

/** Fills fat mass, body-fat % or fat-free mass from the numbers around it. */
export function completeBodyMain(input: BodyMain): { values: BodyMain; calculated: BodyMainKey[] } {
  const v = { ...input };
  const calculated: BodyMainKey[] = [];
  const w = v.weightKg;
  if (w === null || !(w > 0)) return { values: v, calculated };
  const put = (key: BodyMainKey, value: number) => {
    if (!(value >= 0)) return;
    v[key] = round1(value);
    calculated.push(key);
  };
  // Unrounded fat, so the share does not pick up the rounding of the kilograms.
  let fat = v.fatKg;
  if (fat === null && v.fatPct !== null) {
    fat = (w * v.fatPct) / 100;
    put('fatKg', fat);
  } else if (fat === null && v.leanKg !== null) {
    fat = w - v.leanKg;
    put('fatKg', fat);
  }
  if (fat !== null && fat >= 0) {
    if (v.fatPct === null) put('fatPct', (fat / w) * 100);
    if (v.leanKg === null) put('leanKg', w - fat);
  }
  return { values: v, calculated };
}

export type BodyMainCheck =
  | { state: 'incomplete' }
  | { state: 'ok' }
  /** One number breaks both sums; `expected` is what the others say it should be. */
  | { state: 'one'; key: BodyMainKey; expected: number }
  /** They disagree and no single number explains it. */
  | { state: 'many' };

/** fat + fat-free ≈ weight, and body-fat % ≈ fat ÷ weight; names the number that looks mistyped. */
export function checkBodyMain(values: BodyMain): BodyMainCheck {
  const { weightKg: w, fatKg: f, fatPct: p, leanKg: n } = values;
  if (w === null || f === null || p === null || n === null || !(w > 0)) return { state: 'incomplete' };
  const off = (a: number, b: number, tolerance: number) => Math.abs(a - b) > tolerance + 1e-9;
  const sumBad = off(f + n, w, SHEET_TOLERANCE.kg);
  const pctBad = off((f / w) * 100, p, SHEET_TOLERANCE.pct);
  const one = (key: BodyMainKey, expected: number): BodyMainCheck => ({ state: 'one', key, expected: round1(expected) });
  if (sumBad && pctBad) {
    if (f + n > 0 && !off((f / (f + n)) * 100, p, SHEET_TOLERANCE.pct)) return one('weightKg', f + n);
    if (!off(((w - n) / w) * 100, p, SHEET_TOLERANCE.pct)) return one('fatKg', w - n);
    return { state: 'many' };
  }
  if (sumBad) return one('leanKg', w - f);
  if (pctBad) return one('fatPct', (f / w) * 100);
  return { state: 'ok' };
}

export type BodyExtraIssue = 'muscle_over_soft_lean' | 'soft_lean_over_lean' | 'muscle_over_lean' | 'parts_not_lean';

/** Order of the lean compartments, and water + protein + mineral ≈ fat-free mass. */
export function checkBodyExtras(v: {
  leanKg: number | null;
  muscleKg: number | null;
  softLeanKg: number | null;
  waterKg: number | null;
  proteinKg: number | null;
  mineralKg: number | null;
}): BodyExtraIssue[] {
  const out: BodyExtraIssue[] = [];
  if (v.muscleKg !== null && v.softLeanKg !== null && v.muscleKg >= v.softLeanKg) out.push('muscle_over_soft_lean');
  if (v.softLeanKg !== null && v.leanKg !== null && v.softLeanKg >= v.leanKg) out.push('soft_lean_over_lean');
  if (v.muscleKg !== null && v.leanKg !== null && v.muscleKg >= v.leanKg) out.push('muscle_over_lean');
  if (v.leanKg !== null && v.waterKg !== null && v.proteinKg !== null && v.mineralKg !== null) {
    if (Math.abs(v.waterKg + v.proteinKg + v.mineralKg - v.leanKg) > SHEET_TOLERANCE.kg + 1e-9) out.push('parts_not_lean');
  }
  return out;
}

/** Skeletal muscle far from the previous report of the same device: ask, never block. */
export function oddMuscle(muscleKg: number | null, previousKg: number | null): number | null {
  if (muscleKg === null || previousKg === null) return null;
  const diff = round1(Math.abs(muscleKg - previousKg));
  return atLeast(diff, ODD_MUSCLE_KG) ? diff : null;
}

/** One trend line per device: two brands disagree by kilograms on the same person. */
export function bodySeriesKey(brand: string, model: string | null): string {
  const norm = (s: string) => s.trim().toLowerCase().replace(/\s+/g, ' ');
  return `${norm(brand)}|${norm(model ?? '')}`;
}

export interface BodyChange {
  /** to − from, one decimal. */
  diff: number;
  clear: boolean;
  /** −1 / 0 / +1; 0 while the change is inside the device's noise. */
  direction: -1 | 0 | 1;
}

/** Change of one number between two reports of the same device. Null when either is missing. */
export function bodyChange(key: BodyNoiseKey, from: number | null, to: number | null): BodyChange | null {
  if (from === null || to === null) return null;
  const diff = round1(to - from);
  const clear = atLeast(Math.abs(diff), BODY_NOISE[key]);
  return { diff, clear, direction: !clear ? 0 : diff > 0 ? 1 : -1 };
}

export type BodyState =
  | 'fat_down_muscle_kept'
  | 'fat_down_muscle_up'
  | 'fat_down_muscle_down'
  | 'muscle_up'
  | 'both_up'
  | 'fat_up'
  | 'unclear'
  | 'muscle_down';

/** Reading of the fat and muscle directions (plan BR-3 table). */
export function bodyState(fat: -1 | 0 | 1, muscle: -1 | 0 | 1): BodyState {
  if (fat < 0) return muscle > 0 ? 'fat_down_muscle_up' : muscle < 0 ? 'fat_down_muscle_down' : 'fat_down_muscle_kept';
  if (fat > 0) return muscle > 0 ? 'both_up' : 'fat_up';
  return muscle > 0 ? 'muscle_up' : muscle < 0 ? 'muscle_down' : 'unclear';
}

export type Direction = -1 | 0 | 1;
/** Evidence that does not come from the body-composition device; null = no data. */
export interface BodySignals {
  weight: Direction | null;
  waist: Direction | null;
  strength: Direction | null;
}

/**
 * "likely" needs a second, independent signal pointing the same way as the report; one signal alone
 * is "early" (AuraFit's own rule). Fat is backed by the weigh-ins or the waist, muscle by strength.
 */
export function bodyConfidence(state: BodyState, s: BodySignals): 'likely' | 'early' | 'none' {
  const fatWay = (d: Direction) => s.weight === d || s.waist === d;
  switch (state) {
    case 'unclear':
      return 'none';
    case 'fat_down_muscle_kept':
      return fatWay(-1) ? 'likely' : 'early';
    case 'fat_down_muscle_up':
      return fatWay(-1) && s.strength === 1 ? 'likely' : 'early';
    case 'fat_down_muscle_down':
      return fatWay(-1) && s.strength === -1 ? 'likely' : 'early';
    case 'muscle_up':
      return s.strength === 1 ? 'likely' : 'early';
    case 'both_up':
      return fatWay(1) && s.strength === 1 ? 'likely' : 'early';
    case 'fat_up':
      return fatWay(1) ? 'likely' : 'early';
    case 'muscle_down':
      return s.strength === -1 ? 'likely' : 'early';
  }
}

/** Weight counts as moving from 0.25 % of body weight a week (AuraFit's own rule). */
export const WEIGHT_MOVING_PCT_PER_WEEK = 0.25;
export function weightDirection(fromKg: number | null, toKg: number | null, days: number): Direction | null {
  if (fromKg === null || toKg === null || !(fromKg > 0) || days < 7) return null;
  const pctPerWeek = (((toKg - fromKg) / fromKg) * 100 * 7) / days;
  return pctPerWeek >= WEIGHT_MOVING_PCT_PER_WEEK ? 1 : pctPerWeek <= -WEIGHT_MOVING_PCT_PER_WEEK ? -1 : 0;
}

/** Median estimated-1RM change that counts as stronger / weaker (AuraFit's own rule). */
export const STRENGTH_CHANGE_PCT = 5;
/**
 * Strength between two periods: the median change of the best estimated 1RM over the exercises
 * trained in both. Null when they share none.
 */
export function strengthDirection(before: ReadonlyMap<string, number>, after: ReadonlyMap<string, number>): Direction | null {
  const changes: number[] = [];
  for (const [slug, a] of before) {
    const b = after.get(slug);
    if (b !== undefined && a > 0) changes.push(((b - a) / a) * 100);
  }
  if (changes.length === 0) return null;
  changes.sort((x, y) => x - y);
  const mid = Math.floor(changes.length / 2);
  const median = changes.length % 2 === 1 ? changes[mid]! : (changes[mid - 1]! + changes[mid]!) / 2;
  return median >= STRENGTH_CHANGE_PCT ? 1 : median <= -STRENGTH_CHANGE_PCT ? -1 : 0;
}

/** First day a new report is likely to say something. */
export function remeasureOn(last: LocalDate): LocalDate {
  return addDays(last, REMEASURE_DAYS);
}

/** The scale of a gym (clothes, evening) is not the morning scale: off when another weigh-in is near. */
export const WEIGHT_LINK_DAYS = 14;
export function linkWeightByDefault(scanDate: LocalDate, weighInDates: readonly LocalDate[]): boolean {
  return !weighInDates.some((d) => Math.abs(diffDays(d, scanDate)) <= WEIGHT_LINK_DAYS);
}

/** Body-fat marks where the plan changes its pace group and BMR formula (nutrition/targets.ts). */
export const PLAN_BODY_FAT_MARK: Record<Sex, number> = { male: 25, female: 32 };

/**
 * Should the app offer to copy the report's body fat into the profile? It never does it by itself.
 * Crossing the plan's mark moves the calories, so near the mark it waits: more than the noise limit
 * past it, or two reports of the same device on the same side.
 */
export function offerProfileBodyFat(input: {
  sex: Sex | null;
  profilePct: number | null;
  scanPct: number | null;
  previousScanPct: number | null;
}): boolean {
  const { sex, profilePct, scanPct, previousScanPct } = input;
  if (scanPct === null || sex === null) return false;
  if (profilePct !== null && Math.abs(profilePct - scanPct) < 1) return false;
  const mark = PLAN_BODY_FAT_MARK[sex];
  const over = scanPct >= mark;
  const crosses = profilePct === null || profilePct >= mark !== over;
  if (!crosses) return true;
  if (Math.abs(scanPct - mark) > BODY_NOISE.fatPct) return true;
  return previousScanPct !== null && previousScanPct >= mark === over;
}
