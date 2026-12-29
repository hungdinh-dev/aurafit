/**
 * Weekly adaptive TDEE (HLT-03, lifestyle.md §2, nutrition.md §1.6): what the user really burns a
 * day, learned from the food log and the scale, and whether the plan should change.
 *
 * Method: a Kalman filter walks through the days with three hidden values: body tissue (kg), TDEE
 * (kcal) and the water swing on the scale (kg). Each day tissue changes by (eaten − TDEE) / 7,700;
 * each weigh-in then corrects all three, by as much as it deserves given how unsure they are. It
 * copes with gaps and with a mistyped weight, and it says how sure it is.
 *
 * A weight can also jump and stay there because the scale changed (another one, or clothes on). The
 * review therefore reads the weigh-ins in two ways, and only proposes what both of them support.
 *
 * It replaces "change of the smoothed trend over 14 days" (until 2026-12-29). A smoothed trend lags
 * behind the scale, so people losing exactly as planned looked as if they were not, and the app cut
 * 150 kcal a week from most of them.
 *
 * The result is a proposal: the user accepts or declines it, nothing changes by itself.
 *
 * Our own rules, tuned on simulated people whose true TDEE is known (adaptiveTdee.sim.test.ts):
 * every number in `MODEL`, the evidence and data needed, and the weekly step. The bounds
 * 1.1–2.5 × BMR follow FAO/WHO/UNU 2004 (sustainable activity levels ≈ 1.4–2.4; 1.1 leaves room
 * for adaptive thermogenesis).
 */
import { KCAL_PER_KG } from '../nutrition/energy';
import { addDays, compareDates, datesBetween, diffDays, isSunday, maxDate, type LocalDate } from '../time';
import { dailyWeights, type WeighIn } from './weightTrend';

/** Data looked at to decide whether there is enough of it. */
export const REVIEW_WINDOW_DAYS = 14;
export const MIN_WEIGH_INS = 4;
export const MIN_LOGGED_DAYS = 10;
/** Lowering needs nearly every day logged: forgotten food looks like a slower metabolism. */
export const MIN_LOGGED_DAYS_TO_LOWER = 12;
/** Days between the first weigh-in and the first proposal. */
export const MIN_LEARNING_DAYS = 21;
export const MAX_TDEE_STEP_KCAL = 150;
export const MIN_TDEE_CHANGE_KCAL = 75;
/** Standard deviations between the estimate and the TDEE in use. Lowering asks for more evidence. */
export const EVIDENCE_SD = { lower: 1.5, raise: 1 } as const;
/** Eating less than this share of the target: a lower target would not help, a complete log would. */
export const EATING_TO_TARGET_SHARE = 0.95;
/** A day logged under this share of the BMR was not logged completely. */
export const COMPLETE_DAY_BMR_SHARE = 0.5;
/** Water and glycogen settle for about this long after the eating plan changes. */
export const WATER_SHIFT_DAYS = 10;
const TDEE_BOUNDS_BMR = { min: 1.1, max: 2.5 } as const;

const MODEL = {
  /** Uncertainty of the TDEE the plan started with, as a share of it. */
  startTdeeSdShare: 0.12,
  /** How much the real TDEE may drift from one day to the next (kcal). */
  tdeeDriftKcal: 8,
  /** Daily error of the food log, as kg of tissue (0.03 kg ≈ 230 kcal). */
  tissueSdKg: 0.03,
  /** The same while a new plan settles: weight may move without energy. */
  shiftSdKg: 0.25,
  /** Error of one weigh-in (kg). */
  scaleSdKg: 0.4,
  /** Water swing: its size, how much of it is left a day later, and its size on the first day. */
  waterSdKg: 0.6,
  waterMemory: 0.8,
  startWaterSdKg: 0.8,
  /**
   * A weigh-in this many standard deviations from what was expected (about 3 kg) says nothing about
   * energy: a typing error, or another scale.
   */
  outlierSd: 4,
  /** A weigh-in this far off may be the first one on another scale. */
  surprisingSd: 1.5,
  /** Difference between two scales (kg). */
  newLevelSdKg: 2,
  /** How much better "the scale changed" must explain the weigh-ins to be heard (log-likelihood). */
  newLevelFit: 1.5,
  /** How far an unlogged day may be from our guess (kcal). */
  unloggedSdKcal: 700,
} as const;

export interface ExpenditureInput {
  /** Learning starts here: the first plan, or the last time the survey gave another TDEE. */
  from: LocalDate;
  /** Last complete day. */
  asOf: LocalDate;
  startTdeeKcal: number;
  /**
   * Any order; `null` / 0 / a missing day = not logged. `confirmed`: the user said that a very small
   * day really was one (HLT-07).
   */
  intake: readonly { date: LocalDate; kcal: number | null; confirmed?: boolean }[];
  weighIns: readonly WeighIn[];
  /** Days the eating plan changed a lot (`from` always counts as one). */
  planChanges?: readonly LocalDate[];
  bmrKcal?: number | null;
}

export interface ExpenditureEstimate {
  tdeeKcal: number;
  /** Standard deviation of the estimate. */
  sdKcal: number;
}

const positive = (x: number | null | undefined): x is number => x != null && Number.isFinite(x) && x > 0;

/** Days whose food log looks complete → kcal. */
function completeDays(input: Pick<ExpenditureInput, 'intake' | 'bmrKcal'>): Map<LocalDate, number> {
  const least = positive(input.bmrKcal) ? input.bmrKcal * COMPLETE_DAY_BMR_SHARE : 0;
  return new Map(input.intake.flatMap((d) => (positive(d.kcal) && (d.confirmed || d.kcal >= least) ? [[d.date, d.kcal] as const] : [])));
}

interface Day {
  date: LocalDate;
  /** Weigh-in of the morning. */
  scale: number | undefined;
  /** Eaten that day, when the log looks complete. */
  kcal: number | undefined;
  /** An eating plan has just started: water moves the scale. */
  settling: boolean;
}

function daysOf(input: ExpenditureInput): Day[] {
  if (!positive(input.startTdeeKcal)) throw new RangeError('tdee_must_be_positive');
  const eaten = completeDays(input);
  const weights = new Map(dailyWeights(input.weighIns).map((w) => [w.date, w.weightKg]));
  const settling = new Set([input.from, ...(input.planChanges ?? [])].flatMap((c) => datesBetween(c, addDays(c, WATER_SHIFT_DAYS - 1))));
  return datesBetween(input.from, input.asOf).map((date) => ({ date, scale: weights.get(date), kcal: eaten.get(date), settling: settling.has(date) }));
}

/** One way to read the weigh-ins. */
interface Reading extends ExpenditureEstimate {
  /** How well it explains them (log-likelihood): only the difference between two readings counts. */
  fit: number;
  /** Weigh-ins that may be the first one on another scale. */
  surprising: LocalDate[];
}

/** `newLevelOn`: the scale changed that day, so its weigh-in only says where the new level is. */
function read(days: readonly Day[], startTdeeKcal: number, newLevelOn?: LocalDate): Reading | null {
  let fit = 0;
  const surprising: LocalDate[] = [];
  let started = false;
  /** The last weigh-in was an outlier and was left out. */
  let doubted = false;
  let tissue = 0;
  let tdee = startTdeeKcal;
  let water = 0;
  // Covariance of (tissue, tdee, water); symmetric, so six numbers.
  let ww = 0, wt = 0, wb = 0, tt = 0, tb = 0, bb = 0;
  let loggedSum = 0;
  let loggedDays = 0;

  /** All that is known about the weight is this weigh-in: tissue plus an unknown swing. */
  const startAt = (scale: number): void => {
    tissue = scale;
    water = 0;
    bb = MODEL.startWaterSdKg ** 2;
    ww = MODEL.scaleSdKg ** 2 + bb;
    wb = -bb;
    wt = 0;
    tb = 0;
  };

  for (const { date, scale, kcal, settling } of days) {
    if (scale !== undefined && !started) {
      started = true;
      startAt(scale);
      tt = (MODEL.startTdeeSdShare * startTdeeKcal) ** 2;
    } else if (scale !== undefined) {
      // The scale shows tissue + water: share the surprise out by how unsure each value is.
      const hw = ww + wb, ht = wt + tb, hb = wb + bb;
      const s = hw + hb + MODEL.scaleSdKg ** 2;
      const surprise = scale - tissue - water;
      const off = Math.abs(surprise) / Math.sqrt(s);
      const newLevel = date === newLevelOn;
      const outlier = !newLevel && off > MODEL.outlierSd;
      if (off > MODEL.surprisingSd) surprising.push(date);
      const spread = newLevel ? s + MODEL.newLevelSdKg ** 2 : s;
      fit -= (Math.log(spread) + (outlier ? MODEL.outlierSd ** 2 : surprise ** 2 / spread)) / 2;
      if (newLevel) {
        startAt(scale);
      } else if (!outlier) {
        tissue += (hw / s) * surprise;
        tdee += (ht / s) * surprise;
        water += (hb / s) * surprise;
        ww -= (hw * hw) / s; wt -= (hw * ht) / s; wb -= (hw * hb) / s;
        tt -= (ht * ht) / s; tb -= (ht * hb) / s; bb -= (hb * hb) / s;
      } else if (doubted) {
        // Two in a row: the weight really is there now. Go on from it, with what was learned about TDEE.
        startAt(scale);
      }
      doubted = outlier && !doubted;
    }

    if (kcal !== undefined) {
      loggedSum += kcal;
      loggedDays += 1;
    }
    if (!started) continue;

    // A day goes by. Not logged ≠ nothing eaten: guess halfway between the usual logged day and
    // eating as much as is burned (people skip logging more often when they eat more).
    const guess = loggedDays > 0 ? (loggedSum / loggedDays + tdee) / 2 : tdee;
    tissue += ((kcal ?? guess) - tdee) / KCAL_PER_KG;
    water *= MODEL.waterMemory;
    const f = 1 / KCAL_PER_KG;
    const tissueSd = settling ? MODEL.shiftSdKg : MODEL.tissueSdKg;
    ww += -2 * f * wt + f * f * tt + tissueSd ** 2 + (kcal === undefined ? (MODEL.unloggedSdKcal * f) ** 2 : 0);
    wt -= f * tt;
    wb = MODEL.waterMemory * (wb - f * tb);
    tt += MODEL.tdeeDriftKcal ** 2;
    tb *= MODEL.waterMemory;
    bb = MODEL.waterMemory ** 2 * bb + (1 - MODEL.waterMemory ** 2) * MODEL.waterSdKg ** 2;
  }
  return started ? { tdeeKcal: tdee, sdKcal: Math.sqrt(tt), fit, surprising } : null;
}

/** Real daily expenditure learned from `from` to `asOf`; `null` before the first weigh-in. */
export function estimateExpenditure(input: ExpenditureInput): ExpenditureEstimate | null {
  const reading = read(daysOf(input), input.startTdeeKcal);
  return reading && { tdeeKcal: reading.tdeeKcal, sdKcal: reading.sdKcal };
}

/** The same weigh-ins if the scale changed on one day, when that explains them clearly better. */
function readWithNewScale(days: readonly Day[], startTdeeKcal: number, plain: Reading): Reading | null {
  const best = plain.surprising
    .map((date) => read(days, startTdeeKcal, date)!)
    .reduce((a, b) => (b.fit > a.fit ? b : a), plain);
  return best.fit - plain.fit > MODEL.newLevelFit ? best : null;
}

export interface TdeeReviewInput extends ExpenditureInput {
  /** TDEE and daily target in use. */
  currentTdeeKcal: number;
  targetKcal: number;
  /** Lowest target the app may set (`safetyFloorKcal`). */
  floorKcal: number;
}

/**
 * proposed        → ask the user to accept `proposedTdeeKcal`
 * no_change       → the estimate agrees with the plan
 * held            → the estimate is lower, but lowering would be wrong or useless now (see reasons)
 * not_enough_data → nothing can be said yet (see reasons)
 */
export type TdeeReviewStatus = 'proposed' | 'no_change' | 'held' | 'not_enough_data';

export type TdeeReviewReason =
  | 'too_short'
  | 'too_few_weigh_ins'
  | 'too_few_logged_days'
  | 'within_margin'
  | 'eating_under_target'
  | 'at_floor'
  | 'step_limited'
  | 'bounded';

/** What the review looked at, shown to the user next to the proposal. */
export interface TdeeReviewFacts {
  windowStart: LocalDate;
  windowEnd: LocalDate;
  weighIns: number;
  loggedDays: number;
  avgIntakeKcal: number | null;
  /** Days since the first weigh-in used. */
  learningDays: number;
}

export interface TdeeReview {
  status: TdeeReviewStatus;
  reasons: TdeeReviewReason[];
  currentTdeeKcal: number;
  estimatedTdeeKcal: number | null;
  /** Give or take, one standard deviation. */
  marginKcal: number | null;
  /** Only when `status` is `proposed`; a whole ten. */
  proposedTdeeKcal: number | null;
  facts: TdeeReviewFacts;
}

/** True on the weekly review day (Sunday). */
export const isAdaptiveReviewDay = isSunday;

const toTen = (x: number): number => Math.round(x / 10) * 10;

export function reviewTdee(input: TdeeReviewInput): TdeeReview {
  const current = Math.round(input.currentTdeeKcal);
  if (!positive(current)) throw new RangeError('tdee_must_be_positive');
  const windowStart = addDays(input.asOf, -(REVIEW_WINDOW_DAYS - 1));
  const since = maxDate(windowStart, input.from);
  const inWindow = (d: LocalDate): boolean => compareDates(d, since) >= 0 && compareDates(d, input.asOf) <= 0;

  const weights = dailyWeights(input.weighIns).filter((w) => compareDates(w.date, input.from) >= 0 && compareDates(w.date, input.asOf) <= 0);
  const logged = [...completeDays(input)].filter(([date]) => inWindow(date)).map(([, kcal]) => kcal);
  const avgIntake = logged.length > 0 ? logged.reduce((a, b) => a + b, 0) / logged.length : null;
  const facts: TdeeReviewFacts = {
    windowStart,
    windowEnd: input.asOf,
    weighIns: weights.filter((w) => inWindow(w.date)).length,
    loggedDays: logged.length,
    avgIntakeKcal: avgIntake === null ? null : Math.round(avgIntake),
    learningDays: weights[0] ? diffDays(weights[0].date, input.asOf) + 1 : 0,
  };
  const result = (status: TdeeReviewStatus, reasons: TdeeReviewReason[], rest: Partial<TdeeReview> = {}): TdeeReview => ({
    status,
    reasons,
    currentTdeeKcal: current,
    estimatedTdeeKcal: null,
    marginKcal: null,
    proposedTdeeKcal: null,
    facts,
    ...rest,
  });

  const missing: TdeeReviewReason[] = [];
  if (facts.learningDays < MIN_LEARNING_DAYS) missing.push('too_short');
  if (facts.weighIns < MIN_WEIGH_INS) missing.push('too_few_weigh_ins');
  if (facts.loggedDays < MIN_LOGGED_DAYS) missing.push('too_few_logged_days');
  const days = missing.length > 0 ? [] : daysOf(input);
  const plain = read(days, input.startTdeeKcal);
  if (!plain || avgIntake === null) return result('not_enough_data', missing);

  // Two readings: keep the one that asks for the smaller change, and change nothing if they disagree.
  const newScale = readWithNewScale(days, input.startTdeeKcal, plain);
  const gap = (r: Reading): number => (r.tdeeKcal - current) / r.sdKcal;
  const estimate = newScale && Math.abs(gap(newScale)) < Math.abs(gap(plain)) ? newScale : plain;
  const disagree = newScale !== null && gap(newScale) * gap(plain) < 0;

  const seen = { estimatedTdeeKcal: Math.round(estimate.tdeeKcal), marginKcal: Math.round(estimate.sdKcal) };
  const diff = estimate.tdeeKcal - current;
  const evidence = estimate.sdKcal * (diff < 0 ? EVIDENCE_SD.lower : EVIDENCE_SD.raise);
  if (disagree || Math.abs(diff) < Math.max(MIN_TDEE_CHANGE_KCAL, evidence)) return result('no_change', ['within_margin'], seen);

  if (diff < 0) {
    const held: TdeeReviewReason[] = [];
    if (facts.loggedDays < MIN_LOGGED_DAYS_TO_LOWER) held.push('too_few_logged_days');
    if (avgIntake < input.targetKcal * EATING_TO_TARGET_SHARE) held.push('eating_under_target');
    if (input.targetKcal <= input.floorKcal) held.push('at_floor');
    if (held.length > 0) return result('held', held, seen);
  }

  const reasons: TdeeReviewReason[] = [];
  let next = current + Math.max(-MAX_TDEE_STEP_KCAL, Math.min(MAX_TDEE_STEP_KCAL, diff));
  if (Math.abs(diff) > MAX_TDEE_STEP_KCAL) reasons.push('step_limited');
  if (positive(input.bmrKcal)) {
    const bounded = Math.max(input.bmrKcal * TDEE_BOUNDS_BMR.min, Math.min(input.bmrKcal * TDEE_BOUNDS_BMR.max, next));
    if (bounded !== next) reasons.push('bounded');
    next = bounded;
  }
  // The bounds may push the other way (a TDEE already outside them): never flip the direction.
  if (Math.sign(toTen(next) - current) !== Math.sign(diff)) return result('no_change', ['bounded'], seen);
  return result('proposed', reasons, { ...seen, proposedTdeeKcal: toTen(next) });
}
