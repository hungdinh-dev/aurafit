/**
 * The user's answer to a calorie proposal (HLT-03), read back from what the server stored, so it can
 * be shown and taken back on any screen for a day. Pure – tested in `__tests__/calorieAnswer.test.ts`.
 */
import { time } from '@aurafit/core';
import type { Tables, TablesInsert } from '@aurafit/db';

import { isRecord, toJsonValue } from '@/features/coach/lib/json';

import type { ReviewOffer, TdeeReviewRow } from './tdeeReview';

type TargetRow = Tables<'nutrition_targets'>;

/** `decide_tdee_review(…, 'undo')` works this long. */
export const UNDO_HOURS = 24;

export type OpenAnswer = {
  id: string;
  decision: 'accepted' | 'declined';
  /** Daily target after the answer. */
  kcal: number;
  /** First day of the new numbers; null when nothing changed. */
  from: string | null;
  /** The numbers an undo puts back. */
  previous: TargetRow | null;
};

const reviewIdOf = (row: TargetRow): unknown => (isRecord(row.explanation) ? row.explanation.reviewId : undefined);

/**
 * `null` when there is no answer of the last 24 hours, or when the targets were changed again since:
 * then the newer numbers are the user's word. `rows`: newest first, the one of tomorrow included.
 */
export function openAnswer(review: TdeeReviewRow | null, rows: readonly TargetRow[], now: Date, today: string): OpenAnswer | null {
  if (!review?.decided_at || now.getTime() - Date.parse(review.decided_at) >= UNDO_HOURS * 3_600_000) return null;
  if (review.decision === 'declined') {
    const current = rows.find((r) => r.effective_from <= today);
    return current ? { id: review.id, decision: 'declined', kcal: current.kcal, from: null, previous: null } : null;
  }
  const [newest, previous] = rows;
  if (review.decision !== 'accepted' || !newest || reviewIdOf(newest) !== review.id) return null;
  return { id: review.id, decision: 'accepted', kcal: newest.kcal, from: newest.effective_from, previous: previous ?? null };
}

/** The new targets, from tomorrow: today is still judged by the numbers it began with. The goal stays as it is. */
export function acceptedTargets(userId: string, offer: Pick<ReviewOffer, 'plan' | 'proposal'>, today: string): TablesInsert<'nutrition_targets'> {
  const { targets, explanation } = offer.plan.result;
  return {
    user_id: userId,
    reason: 'manual',
    effective_from: time.addDays(today, 1),
    ...targets,
    // `tdeeSource` in here tells the next review that this TDEE was measured.
    explanation: toJsonValue({ ...explanation, origin: 'review', reviewId: offer.proposal.id }),
  };
}

/** The numbers before the answer, again from the day the new ones would start (the newest row of a day counts). */
export function restoredTargets(answer: { from: string; previous: TargetRow }, today: string): TablesInsert<'nutrition_targets'> {
  const { id: _id, created_at: _createdAt, ...row } = answer.previous;
  return {
    ...row,
    reason: 'manual',
    effective_from: time.maxDate(answer.from, today),
    explanation: toJsonValue(isRecord(row.explanation) ? row.explanation : {}),
  };
}
