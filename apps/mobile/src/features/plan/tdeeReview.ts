import { health, nutrition, time } from '@aurafit/core';
import type { Tables } from '@aurafit/db';
import type { TFunction } from 'i18next';
import { z } from 'zod';

import type { Formatter } from '@/features/coach/lib/format';

/**
 * Weekly review of the calorie target (HLT-03): what the newest `tdee_reviews` row means for the user
 * now, the daily target a proposal leads to, and the sentences. Core `reviewTdee` decides on the
 * server; calories only change when the user accepts. No React, no I/O (tested).
 */
export type TdeeReviewRow = Tables<'tdee_reviews'>;

/** An unanswered proposal is offered for two weeks (our own rule): after that its numbers are too old. */
export const PROPOSAL_MAX_AGE_DAYS = 14;

/** The `nutrition_targets` row in use. `measured` = its TDEE is not the formula's. */
export type TargetInUse = { tdeeKcal: number; measured: boolean };

export type ReviewNote =
  | { key: 'accepted' | 'declined' | 'outdated' | 'expired' }
  | { key: 'within_margin' | 'bounded' }
  | { key: 'declined_recently' | 'at_floor' | 'eating_under_target' }
  | { key: 'too_few_logged_days'; loggedDays: number | null }
  /** Only what is missing has a number. */
  | { key: 'not_enough_data'; weighIns: number | null; loggedDays: number | null; learningDays: number | null };

export type ReviewProposal = {
  id: string;
  direction: 'lower' | 'higher';
  /** TDEE in use, measured (± one standard deviation) and proposed, kcal per day. */
  currentKcal: number;
  estimatedKcal: number;
  marginKcal: number | null;
  proposedKcal: number;
  weighIns: number | null;
  loggedDays: number | null;
  stepLimited: boolean;
};

export type ReviewView =
  | { kind: 'none' }
  | { kind: 'note'; date: string; note: ReviewNote }
  | { kind: 'proposal'; proposal: ReviewProposal };

const Facts = z
  .object({ weighIns: z.number(), loggedDays: z.number(), learningDays: z.number() })
  .partial()
  .catch({});

/** Most useful reason first; the row may carry several. */
const HELD_REASONS = ['declined_recently', 'at_floor', 'eating_under_target'] as const;

/** What to show for the newest review (null before the first one). */
export function reviewView(row: TdeeReviewRow | null, inUse: TargetInUse | null, today: string): ReviewView {
  if (!row) return { kind: 'none' };
  const note = (n: ReviewNote): ReviewView => ({ kind: 'note', date: row.review_date, note: n });
  const facts = Facts.parse(row.facts);
  const has = (reason: string) => row.reasons.includes(reason);

  switch (row.status) {
    case 'no_change':
      return note({ key: has('bounded') ? 'bounded' : 'within_margin' });
    case 'held': {
      const reason = HELD_REASONS.find(has);
      return note(reason ? { key: reason } : { key: 'too_few_logged_days', loggedDays: facts.loggedDays ?? null });
    }
    case 'not_enough_data':
      return note({
        key: 'not_enough_data',
        weighIns: has('too_few_weigh_ins') ? (facts.weighIns ?? null) : null,
        loggedDays: has('too_few_logged_days') ? (facts.loggedDays ?? null) : null,
        learningDays: has('too_short') ? (facts.learningDays ?? null) : null,
      });
    case 'proposed': {
      if (row.decision) return note({ key: row.decision === 'accepted' ? 'accepted' : 'declined' });
      const proposed = row.tdee_proposed_kcal;
      if (proposed === null || inUse === null) return { kind: 'none' };
      // The plan was saved but the answer never reached the server: accepted all the same.
      if (inUse.measured && inUse.tdeeKcal === proposed) return note({ key: 'accepted' });
      if (time.diffDays(row.review_date, today) > PROPOSAL_MAX_AGE_DAYS) return note({ key: 'expired' });
      const step = proposed - inUse.tdeeKcal;
      if (inUse.tdeeKcal !== row.tdee_current_kcal) {
        // The plan changed after the review: still valid only as one step in the same direction
        // (+ 5: the server rounds the proposal to tens).
        const sameWay = Math.sign(step) === Math.sign(proposed - row.tdee_current_kcal);
        if (!sameWay || Math.abs(step) > health.MAX_TDEE_STEP_KCAL + 5) return note({ key: 'outdated' });
      }
      return {
        kind: 'proposal',
        proposal: {
          id: row.id,
          direction: step < 0 ? 'lower' : 'higher',
          currentKcal: inUse.tdeeKcal,
          estimatedKcal: row.tdee_estimated_kcal ?? proposed,
          marginKcal: row.margin_kcal,
          proposedKcal: proposed,
          weighIns: facts.weighIns ?? null,
          loggedDays: facts.loggedDays ?? null,
          stepLimited: has('step_limited'),
        },
      };
    }
    default:
      return { kind: 'none' };
  }
}

export type ReviewOffer = {
  proposal: ReviewProposal;
  /** What "Áp dụng" saves: the user's plan with the proposed TDEE. */
  input: nutrition.PlanInput;
  plan: nutrition.PlanSummary;
  /** Daily target in use. */
  fromKcal: number;
  /** False = the daily target stays (for example at the safety floor): nothing to apply. */
  changed: boolean;
};

/**
 * The daily targets behind a proposal, through the same function as a plan the user edits by hand:
 * current goal, pace, caps and safety floor, with the proposed TDEE as the user's own. The target
 * only moves the way the measurement points: burning more than assumed never means eating less.
 */
export function reviewOffer(proposal: ReviewProposal, saved: nutrition.PlanInput, fromKcal: number): ReviewOffer {
  const input = { ...saved, tdeeKcal: proposal.proposedKcal };
  const plan = nutrition.planSummary(input);
  const diff = plan.kcal - fromKcal;
  return { proposal, input, plan, fromKcal, changed: proposal.direction === 'lower' ? diff < 0 : diff > 0 };
}

// ---------------------------------------------------------------------------------------------
// Sentences

type PlanT = TFunction<'plan'>;

const toTen = (x: number) => Math.round(x / 10) * 10;

/** "chưa đủ dữ liệu. Trong 14 ngày: 2/4 lần cân." – follows "Lần xem gần nhất 28/12: ". */
export function reviewNoteText(note: ReviewNote, t: PlanT, f: Formatter): string {
  if (note.key === 'too_few_logged_days') {
    const rule = t('review.notes.too_few_logged_days', { need: health.MIN_LOGGED_DAYS_TO_LOWER, days: health.REVIEW_WINDOW_DAYS });
    return note.loggedDays === null ? rule : `${rule} ${t('review.missing.thisTime', { have: note.loggedDays })}`;
  }
  if (note.key !== 'not_enough_data') return t(`review.notes.${note.key}`);
  const parts = [t('review.notes.not_enough_data')];
  const inWindow: string[] = [];
  if (note.weighIns !== null) inWindow.push(t('review.missing.weighIns', { have: note.weighIns, need: health.MIN_WEIGH_INS }));
  if (note.loggedDays !== null) inWindow.push(t('review.missing.loggedDays', { have: note.loggedDays, need: health.MIN_LOGGED_DAYS }));
  if (inWindow.length > 0) parts.push(t('review.missing.window', { days: health.REVIEW_WINDOW_DAYS, list: inWindow.join(', ') }));
  if (note.learningDays !== null) parts.push(t('review.missing.start', { need: health.MIN_LEARNING_DAYS, have: f.num(note.learningDays) }));
  return parts.join(' ');
}

/** The muted line about the last review, or how reviews work when there is none to report. */
export function reviewLineText(view: ReviewView, t: PlanT, f: Formatter): string {
  if (view.kind !== 'note') return t('review.none');
  return t('review.last', { date: f.dayMonth(view.date), note: reviewNoteText(view.note, t, f) });
}

/** Why the change is proposed, in one sentence. Rounded to tens: the estimate is not finer than that. */
export function reviewWhyText(p: ReviewProposal, t: PlanT, f: Formatter): string {
  return t(`review.why.${p.direction}`, {
    tdee: f.num(toTen(p.estimatedKcal)),
    margin: p.marginKcal === null ? '' : t('review.margin', { kcal: f.num(Math.max(10, toTen(p.marginKcal))) }),
    current: f.num(p.currentKcal),
  });
}

/** What the measurement is based on, null when the row does not say. */
export function reviewFactsText(p: ReviewProposal, t: PlanT): string | null {
  if (p.weighIns === null || p.loggedDays === null) return null;
  return t('review.facts', { weighIns: p.weighIns, loggedDays: p.loggedDays, days: health.REVIEW_WINDOW_DAYS });
}

/** Why there is nothing to apply although the measured TDEE differs. */
export function reviewUnchangedText(o: ReviewOffer, t: PlanT, f: Formatter): string {
  const atFloor = o.plan.kcal <= o.plan.result.explanation.floorKcal;
  return t(atFloor ? 'review.unchanged.floor' : 'review.unchanged.same', { kcal: f.num(o.fromKcal) });
}
