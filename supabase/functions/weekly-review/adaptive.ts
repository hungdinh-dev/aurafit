// Weekly review of the daily burn (HLT-03, HLT-02): stored rows → core `reviewTdee` → a `tdee_reviews`
// row. Pure, no I/O (checked by supabase/scripts/check-close-day.mjs). Core owns the formula; this
// file only says which days and which target it learns from. Named imports from the core source files
// keep the bundle small enough to deploy.
import type { Json, Tables } from '@aurafit/db';
import { reviewTdee } from '../../../packages/core/src/health/adaptiveTdee.ts';
import { bmr, safetyFloorKcal, validateBodyProfile } from '../../../packages/core/src/nutrition/energy.ts';
import { sumNutrients } from '../../../packages/core/src/nutrition/nutrients.ts';
import type { Sex } from '../../../packages/core/src/nutrition/types.ts';
import { ageOn } from '../../../packages/core/src/time/dates.ts';
import { dayWeightKg } from '../_shared/samples.ts';
import { addDays, daysBetween, localDateOf } from '../_shared/time.ts';

// Our own rules (2026-12-29).
/** Older days say little about what the user burns now. */
export const LEARNING_DAYS = 120;
/** The last days are read from the log itself: food and weight added late count, also when close-day no longer looks back. */
export const LIVE_DAYS = 8;
/** A TDEE that differs this much from the one before is a new start; less is the same plan at another weight. */
const NEW_START_SHARE = 0.05;
/** A target change of this size moves water and glycogen: the scale says little for some days. */
const PLAN_CHANGE_KCAL = 300;
/** After "keep as is", the same direction is not proposed again for two weeks. */
export const DECLINE_PAUSE_DAYS = 14;

type Target = Pick<Tables<'nutrition_targets'>, 'effective_from' | 'created_at' | 'reason' | 'tdee_kcal' | 'kcal' | 'explanation'>;

export interface ReviewRows {
  profile: Pick<Tables<'profiles'>, 'sex' | 'birth_date' | 'height_cm'> | null;
  /** All targets of the user, any order. */
  targets: Target[];
  /** Closed days of the last LEARNING_DAYS, any order. */
  days: Pick<Tables<'daily_summaries'>, 'local_date' | 'kcal_in' | 'weight_kg' | 'weight_trend_kg'>[];
  /** What is logged for the last LIVE_DAYS, any order. */
  meals: (Pick<Tables<'meal_entries'>, 'local_date'> & { meal_items: Pick<Tables<'meal_items'>, 'kcal'>[] })[];
  weighIns: Pick<Tables<'health_samples'>, 'local_date' | 'value' | 'source' | 'start_at'>[];
  /** What the user said about the food log of a day. */
  marks: Pick<Tables<'intake_day_marks'>, 'local_date' | 'mark'>[];
  /** Proposals the user declined lately. */
  declined: Pick<Tables<'tdee_reviews'>, 'tdee_current_kcal' | 'tdee_proposed_kcal' | 'decided_at'>[];
}

export type ReviewRow = Pick<
  Tables<'tdee_reviews'>,
  'review_date' | 'status' | 'reasons' | 'tdee_current_kcal' | 'tdee_estimated_kcal' | 'margin_kcal' | 'tdee_proposed_kcal'
> & { facts: Json };

/** Targets in the order they were used; of several saved for one day the last one counts. */
function targetHistory(targets: Target[], until: string): Target[] {
  const byDate = new Map<string, Target>();
  for (const t of targets) {
    const same = byDate.get(t.effective_from);
    if (t.effective_from <= until && (!same || same.created_at < t.created_at)) byDate.set(t.effective_from, t);
  }
  return [...byDate.values()].sort((a, b) => (a.effective_from < b.effective_from ? -1 : 1));
}

/** Its TDEE comes from a review (accepted, or set by the server before 2026-12-29), not from the formula. */
function isMeasured(t: Target): boolean {
  return t.reason === 'weekly_adjust' || (t.explanation as { tdeeSource?: unknown } | null)?.tdeeSource === 'provided';
}

/** Where learning starts: the last time the formula gave another TDEE, else the first target. */
function learningStart(history: Target[]): { date: string; tdeeKcal: number } | null {
  const known = history.flatMap((t) => (t.tdee_kcal === null ? [] : [{ t, tdeeKcal: t.tdee_kcal }]));
  for (let i = known.length - 1; i >= 0; i--) {
    const { t, tdeeKcal } = known[i]!;
    const before = known[i - 1]?.tdeeKcal;
    if (before === undefined || (!isMeasured(t) && Math.abs(tdeeKcal - before) >= NEW_START_SHARE * before)) {
      return { date: t.effective_from, tdeeKcal };
    }
  }
  return null;
}

function bmrOf(profile: ReviewRows['profile'], weightKg: number | null, asOf: string): number | null {
  if (!profile?.birth_date || !profile.height_cm || !weightKg) return null;
  const body = { sex: sexOf(profile), ageYears: ageOn(profile.birth_date, asOf), heightCm: Number(profile.height_cm), weightKg };
  return validateBodyProfile(body).length > 0 ? null : bmr(body);
}

function sexOf(profile: ReviewRows['profile']): Sex | null {
  return profile?.sex === 'male' || profile?.sex === 'female' ? profile.sex : null;
}

/** Food and weight per day up to `asOf`: older days as close-day stored them, the last LIVE_DAYS from the log. */
function daysUntil(rows: ReviewRows, asOf: string): { date: string; kcal: number; weightKg: number | null }[] {
  const liveFrom = addDays(asOf, 1 - LIVE_DAYS);
  const stored = rows.days
    .filter((d) => d.local_date < liveFrom)
    .map((d) => ({ date: d.local_date, kcal: Number(d.kcal_in), weightKg: d.weight_kg === null ? null : Number(d.weight_kg) }));
  const live = Array.from({ length: LIVE_DAYS }, (_, i) => addDays(liveFrom, i)).map((date) => ({
    date,
    kcal: sumNutrients(rows.meals.filter((m) => m.local_date === date).flatMap((m) => m.meal_items)).kcal,
    weightKg: dayWeightKg(rows.weighIns.filter((w) => w.local_date === date)),
  }));
  return [...stored, ...live];
}

/** The review of one Sunday; `null` when the user has no target or its TDEE is unknown. */
export function weeklyTdeeReview(rows: ReviewRows, reviewDate: string, timezone: string): ReviewRow | null {
  const history = targetHistory(rows.targets, reviewDate);
  const inUse = history.at(-1);
  const start = learningStart(history);
  if (!inUse?.tdee_kcal || !start) return null;

  const asOf = addDays(reviewDate, -1); // the last closed day
  const oldest = addDays(asOf, 1 - LEARNING_DAYS);
  const days = daysUntil(rows, asOf);
  const marks = new Map(rows.marks.map((m) => [m.local_date, m.mark]));
  const trendKg = [...rows.days].sort((a, b) => (a.local_date < b.local_date ? -1 : 1))
    .flatMap((d) => (d.weight_trend_kg === null ? [] : [Number(d.weight_trend_kg)])).at(-1) ?? null;
  const bmrKcal = bmrOf(rows.profile, trendKg, asOf);

  const review = reviewTdee({
    from: start.date > oldest ? start.date : oldest,
    asOf,
    startTdeeKcal: start.tdeeKcal,
    // Not logged is not zero.
    intake: days.map(({ date, kcal }) => ({
      date,
      kcal: kcal > 0 && marks.get(date) !== 'skip' ? kcal : null,
      confirmed: marks.get(date) === 'complete',
    })),
    weighIns: days.flatMap(({ date, weightKg }) => (weightKg === null ? [] : [{ date, weightKg }])),
    planChanges: history
      .filter((t, i) => i > 0 && Math.abs(t.kcal - history[i - 1]!.kcal) >= PLAN_CHANGE_KCAL)
      .map((t) => t.effective_from),
    bmrKcal,
    currentTdeeKcal: inUse.tdee_kcal,
    targetKcal: inUse.kcal,
    floorKcal: safetyFloorKcal(bmrKcal ?? 0, sexOf(rows.profile)),
  });

  const { proposedTdeeKcal: proposed, currentTdeeKcal: current } = review;
  const declined = proposed !== null && rows.declined.some((d) =>
    d.decided_at !== null && d.tdee_proposed_kcal !== null
    && Math.sign(d.tdee_proposed_kcal - d.tdee_current_kcal) === Math.sign(proposed - current)
    && daysBetween(localDateOf(new Date(d.decided_at), timezone), reviewDate) < DECLINE_PAUSE_DAYS);

  return {
    review_date: reviewDate,
    status: declined ? 'held' : review.status,
    reasons: declined ? ['declined_recently'] : review.reasons,
    tdee_current_kcal: current,
    tdee_estimated_kcal: review.estimatedTdeeKcal,
    margin_kcal: review.marginKcal,
    tdee_proposed_kcal: declined ? null : proposed,
    facts: { ...review.facts },
  };
}
