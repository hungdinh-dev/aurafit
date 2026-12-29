import type { Tables } from '@aurafit/db';

import { acceptedTargets, openAnswer, restoredTargets } from '../calorieAnswer';
import type { TdeeReviewRow } from '../tdeeReview';

const TODAY = '2027-01-03';
const NOW = new Date('2027-01-03T14:00:00Z');

const review = (over: Partial<TdeeReviewRow>): TdeeReviewRow => ({
  id: 'review-1',
  user_id: 'user-1',
  review_date: TODAY,
  status: 'proposed',
  reasons: [],
  tdee_current_kcal: 2234,
  tdee_estimated_kcal: 2350,
  margin_kcal: 60,
  tdee_proposed_kcal: 2350,
  facts: {},
  decision: 'accepted',
  decided_at: '2027-01-03T13:00:00Z',
  created_at: '2027-01-03T13:00:00Z',
  ...over,
});

const target = (over: Partial<Tables<'nutrition_targets'>>): Tables<'nutrition_targets'> => ({
  id: 'old',
  user_id: 'user-1',
  created_at: '2026-12-13T00:00:00Z',
  effective_from: '2026-12-13',
  reason: 'manual',
  tdee_kcal: 2234,
  kcal: 1850,
  protein_g: 150,
  carb_g: 180,
  fat_g: 55,
  sugar_g: 46,
  fiber_g: 26,
  sodium_mg: 2000,
  explanation: { origin: 'plan' },
  ...over,
});
const old = target({});
const accepted = target({ id: 'new', effective_from: '2027-01-04', kcal: 1970, explanation: { origin: 'review', reviewId: 'review-1' } });

describe('openAnswer', () => {
  it('reads an accepted proposal back from the new targets', () => {
    expect(openAnswer(review({}), [accepted, old], NOW, TODAY)).toEqual({
      id: 'review-1', decision: 'accepted', kcal: 1970, from: '2027-01-04', previous: old,
    });
  });

  it('reads a declined one with the numbers that stay', () => {
    expect(openAnswer(review({ decision: 'declined' }), [old], NOW, TODAY)).toEqual({
      id: 'review-1', decision: 'declined', kcal: 1850, from: null, previous: null,
    });
  });

  it('is over after a day, and when the numbers were changed again', () => {
    expect(openAnswer(review({}), [accepted, old], new Date('2027-01-04T13:00:00Z'), '2027-01-04')).toBeNull();
    const edited = target({ id: 'newer', effective_from: '2027-01-04', kcal: 1900 });
    expect(openAnswer(review({}), [edited, accepted, old], NOW, TODAY)).toBeNull();
  });

  it('knows no answer without a decision', () => {
    expect(openAnswer(review({ decision: null, decided_at: null }), [old], NOW, TODAY)).toBeNull();
    expect(openAnswer(null, [old], NOW, TODAY)).toBeNull();
  });
});

it('accepting starts tomorrow and remembers which proposal it was', () => {
  const offer = {
    proposal: { id: 'review-1' },
    plan: { result: { targets: { tdee_kcal: 2350, kcal: 1970, protein_g: 150, carb_g: 205, fat_g: 60, sugar_g: 49, fiber_g: 28, sodium_mg: 2000 }, explanation: { tdeeKcal: 2350, tdeeSource: 'provided' } } },
  } as unknown as Parameters<typeof acceptedTargets>[1];
  expect(acceptedTargets('user-1', offer, '2026-12-31')).toMatchObject({
    user_id: 'user-1',
    reason: 'manual',
    effective_from: '2027-01-01',
    kcal: 1970,
    explanation: { tdeeSource: 'provided', origin: 'review', reviewId: 'review-1' },
  });
});

describe('restoredTargets', () => {
  it('puts the old numbers back from the same day, as a new row', () => {
    const row = restoredTargets({ from: '2027-01-04', previous: old }, TODAY);
    expect(row).toMatchObject({ user_id: 'user-1', kcal: 1850, effective_from: '2027-01-04', explanation: { origin: 'plan' } });
    expect(row).not.toHaveProperty('id');
    expect(row).not.toHaveProperty('created_at');
  });

  it('never writes into the past', () => {
    expect(restoredTargets({ from: '2027-01-04', previous: old }, '2027-01-05').effective_from).toBe('2027-01-05');
  });
});
