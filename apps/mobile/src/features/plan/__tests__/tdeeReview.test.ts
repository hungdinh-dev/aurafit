import { health, nutrition, time } from '@aurafit/core';
import { createInstance } from 'i18next';

import { makeFormatter } from '@/features/coach/lib/format';
import { planRows } from '@/features/profile/planRows';
import en from '@/i18n/en/plan.json';
import vi from '@/i18n/vi/plan.json';

import { accountPlanInput } from '../model';
import {
  PROPOSAL_MAX_AGE_DAYS,
  reviewFactsText,
  reviewLineText,
  reviewNoteText,
  reviewOffer,
  reviewUnchangedText,
  reviewView,
  reviewWhyText,
  type ReviewNote,
  type ReviewProposal,
  type TargetInUse,
  type TdeeReviewRow,
} from '../tdeeReview';

const SUNDAY = '2027-01-03';
const TODAY = '2027-01-05';

const row = (over: Partial<TdeeReviewRow> = {}): TdeeReviewRow => ({
  id: 'review-1',
  user_id: 'user-1',
  review_date: SUNDAY,
  status: 'proposed',
  reasons: [],
  tdee_current_kcal: 2400,
  tdee_estimated_kcal: 2287,
  margin_kcal: 58,
  tdee_proposed_kcal: 2290,
  facts: { windowStart: '2026-12-20', windowEnd: '2027-01-02', weighIns: 9, loggedDays: 13, avgIntakeKcal: 1950, learningDays: 35 },
  decision: null,
  decided_at: null,
  created_at: '2027-01-03T13:00:00Z',
  ...over,
});
const formula: TargetInUse = { tdeeKcal: 2400, measured: false };

const proposalOf = (over: Partial<TdeeReviewRow> = {}, inUse = formula, today = TODAY): ReviewProposal => {
  const view = reviewView(row(over), inUse, today);
  if (view.kind !== 'proposal') throw new Error(`no proposal: ${JSON.stringify(view)}`);
  return view.proposal;
};
const noteOf = (over: Partial<TdeeReviewRow>, inUse: TargetInUse | null = formula, today = TODAY): ReviewNote => {
  const view = reviewView(row(over), inUse, today);
  if (view.kind !== 'note') throw new Error(`no note: ${JSON.stringify(view)}`);
  return view.note;
};

describe('reviewView: open proposal', () => {
  it('offers an unanswered proposal with what it is based on', () => {
    expect(proposalOf()).toEqual({
      id: 'review-1',
      direction: 'lower',
      currentKcal: 2400,
      estimatedKcal: 2287,
      marginKcal: 58,
      proposedKcal: 2290,
      weighIns: 9,
      loggedDays: 13,
      stepLimited: false,
    });
    const raise = proposalOf({ tdee_estimated_kcal: 2700, tdee_proposed_kcal: 2550, reasons: ['step_limited'] });
    expect(raise).toMatchObject({ direction: 'higher', stepLimited: true });
  });

  it('is offered for two weeks, then only mentioned', () => {
    const last = time.addDays(SUNDAY, PROPOSAL_MAX_AGE_DAYS);
    expect(reviewView(row(), formula, last).kind).toBe('proposal');
    expect(noteOf({}, formula, time.addDays(last, 1))).toEqual({ key: 'expired' });
  });

  it('is closed once answered', () => {
    expect(noteOf({ decision: 'accepted' })).toEqual({ key: 'accepted' });
    expect(noteOf({ decision: 'declined' })).toEqual({ key: 'declined' });
  });

  it('counts as accepted when the plan was saved but the answer got lost', () => {
    expect(noteOf({}, { tdeeKcal: 2290, measured: true })).toEqual({ key: 'accepted' });
    // Even when it is old by now.
    expect(noteOf({}, { tdeeKcal: 2290, measured: true }, '2027-02-20')).toEqual({ key: 'accepted' });
    // The same number out of the formula is not an answer.
    expect(reviewView(row({ tdee_current_kcal: 2290, tdee_proposed_kcal: 2140 }), { tdeeKcal: 2290, measured: false }, TODAY).kind).toBe('proposal');
  });

  it('after a plan change it only stands as one step in the same direction', () => {
    // Another pace: the formula runs on the latest weight again, a few kcal less.
    expect(proposalOf({}, { tdeeKcal: 2370, measured: false })).toMatchObject({ direction: 'lower', currentKcal: 2370 });
    expect(noteOf({}, { tdeeKcal: 2700, measured: false })).toEqual({ key: 'outdated' });
    expect(noteOf({}, { tdeeKcal: 2200, measured: false })).toEqual({ key: 'outdated' });
    expect(noteOf({}, { tdeeKcal: 2290, measured: false })).toEqual({ key: 'outdated' });
    // Same TDEE as reviewed: valid even past one step (a TDEE outside the plausible range comes back to it).
    expect(proposalOf({ tdee_current_kcal: 3000, tdee_proposed_kcal: 2800, reasons: ['bounded'] }, { tdeeKcal: 3000, measured: false }).proposedKcal).toBe(2800);
  });

  it('agrees with what core proposes, rounding included', () => {
    for (const current of [2404, 2396, 2400]) {
      const proposed = Math.round((current - health.MAX_TDEE_STEP_KCAL) / 10) * 10;
      const view = reviewView(row({ tdee_current_kcal: current, tdee_proposed_kcal: proposed }), { tdeeKcal: current, measured: false }, TODAY);
      expect(view.kind).toBe('proposal');
    }
  });

  it('shows nothing it cannot explain', () => {
    expect(reviewView(null, formula, TODAY)).toEqual({ kind: 'none' });
    expect(reviewView(row(), null, TODAY)).toEqual({ kind: 'none' });
    expect(reviewView(row({ tdee_proposed_kcal: null }), formula, TODAY)).toEqual({ kind: 'none' });
    expect(reviewView(row({ status: 'something_new' }), formula, TODAY)).toEqual({ kind: 'none' });
  });
});

describe('reviewView: nothing to answer', () => {
  it('keeps the date of the review', () => {
    expect(reviewView(row({ status: 'no_change', reasons: ['within_margin'], tdee_proposed_kcal: null }), formula, TODAY)).toEqual({
      kind: 'note',
      date: SUNDAY,
      note: { key: 'within_margin' },
    });
  });

  it('no change, inside the margin or outside the plausible range', () => {
    expect(noteOf({ status: 'no_change', reasons: ['bounded'] })).toEqual({ key: 'bounded' });
    expect(noteOf({ status: 'no_change', reasons: [] })).toEqual({ key: 'within_margin' });
  });

  it('held: one reason, the most useful first', () => {
    const held = (...reasons: string[]) => noteOf({ status: 'held', reasons });
    expect(held('too_few_logged_days', 'eating_under_target', 'at_floor')).toEqual({ key: 'at_floor' });
    expect(held('too_few_logged_days', 'eating_under_target')).toEqual({ key: 'eating_under_target' });
    expect(held('declined_recently')).toEqual({ key: 'declined_recently' });
    expect(held('too_few_logged_days')).toEqual({ key: 'too_few_logged_days', loggedDays: 13 });
  });

  it('not enough data: numbers only for what is missing', () => {
    const facts = { weighIns: 2, loggedDays: 6, learningDays: 9 };
    const missing = (...reasons: string[]) => noteOf({ status: 'not_enough_data', reasons, facts });
    expect(missing('too_few_weigh_ins')).toEqual({ key: 'not_enough_data', weighIns: 2, loggedDays: null, learningDays: null });
    expect(missing('too_short', 'too_few_weigh_ins', 'too_few_logged_days')).toEqual({ key: 'not_enough_data', weighIns: 2, loggedDays: 6, learningDays: 9 });
    expect(missing()).toEqual({ key: 'not_enough_data', weighIns: null, loggedDays: null, learningDays: null });
  });

  it('survives a row without facts', () => {
    expect(noteOf({ status: 'not_enough_data', reasons: ['too_short'], facts: {} })).toMatchObject({ learningDays: null });
    expect(noteOf({ status: 'held', reasons: ['too_few_logged_days'], facts: { loggedDays: 'x' } })).toEqual({ key: 'too_few_logged_days', loggedDays: null });
  });
});

async function makeT(lng: 'vi' | 'en') {
  const i18n = createInstance();
  await i18n.init({ lng, defaultNS: 'plan', resources: { vi: { plan: vi }, en: { plan: en } }, interpolation: { escapeValue: false } });
  return { t: i18n.t as unknown as Parameters<typeof reviewNoteText>[1], f: makeFormatter(lng) };
}

/** Sample person: man 30 y, 175 cm, 80 kg, "Vừa" to 72 kg. */
const saved = accountPlanInput(
  {
    profile: { sex: 'male', birth_date: '1996-05-01', height_cm: 175, activity_level: 'light', experience_level: 'beginner', body_fat_pct: null },
    weightKg: 80,
    goal: { goal_type: 'lose_fat', pace: 'medium', target_weight_kg: 72, target_date: '2027-06-30' },
    targets: { tdee_kcal: 2400, kcal: 1960, adaptive: false },
  },
  TODAY,
)!;

describe('reviewOffer: the daily target behind a proposal', () => {
  it('is the user’s own plan with the proposed TDEE, macros included', () => {
    const offer = reviewOffer(proposalOf(), saved, 1960);
    const byHand = nutrition.planSummary({ ...saved, tdeeKcal: 2290 });
    expect(offer.plan).toEqual(byHand);
    expect(offer.changed).toBe(true);
    expect(offer.plan.kcal).toBeLessThan(1960);
    expect(offer.plan.result.targets.tdee_kcal).toBe(2290);
    // Goal, pace, target and deadline stay the user's.
    expect({ ...offer.input, tdeeKcal: null }).toEqual(saved);
  });

  it('raises the target when the user burns more than assumed', () => {
    const offer = reviewOffer(proposalOf({ tdee_estimated_kcal: 2530, tdee_proposed_kcal: 2530 }), saved, 1960);
    expect(offer.changed).toBe(true);
    expect(offer.plan.kcal).toBeGreaterThan(1960);
  });

  it('never goes below the safety floor, and says there is nothing to apply there', async () => {
    const low = { ...saved, sex: 'female' as const, weightKg: 52, heightCm: 158, targetWeightKg: 48 };
    const floor = nutrition.planSummary({ ...low, tdeeKcal: 1500 }).result.explanation.floorKcal;
    const proposal = proposalOf({ tdee_current_kcal: 1600, tdee_estimated_kcal: 1490, tdee_proposed_kcal: 1490 }, { tdeeKcal: 1600, measured: false });
    const above = reviewOffer(proposal, low, 1310);
    expect(above.plan.kcal).toBe(floor);
    expect(above.changed).toBe(true);
    const atFloor = reviewOffer(proposal, low, floor);
    expect(atFloor.changed).toBe(false);
    const { t, f } = await makeT('vi');
    expect(reviewUnchangedText(atFloor, t, f)).toBe('Mục tiêu vẫn là 1.200 kcal mỗi ngày vì đây là mức tối thiểu an toàn.');
    expect(reviewUnchangedText(reviewOffer(proposalOf(), saved, 1500), t, f)).toBe('Mục tiêu 1.500 kcal mỗi ngày vẫn phù hợp, không cần đổi.');
  });

  it('never turns a higher TDEE into eating less, or a lower one into eating more', () => {
    // The target in use comes from other rules, so the plan lands on the other side of it.
    expect(reviewOffer(proposalOf({ tdee_proposed_kcal: 2480, tdee_estimated_kcal: 2480 }), saved, 2300).changed).toBe(false);
    expect(reviewOffer(proposalOf(), saved, 1500).changed).toBe(false);
  });
});

describe('what "Áp dụng" stores', () => {
  const offer = reviewOffer(proposalOf(), saved, 1960);
  const { goal, target } = planRows('user-1', { input: offer.input, plan: offer.plan, today: TODAY });

  it('a manual target whose TDEE counts as measured', () => {
    expect(target).toMatchObject({ user_id: 'user-1', reason: 'manual', effective_from: TODAY, tdee_kcal: 2290, kcal: offer.plan.kcal });
    expect(target.explanation).toMatchObject({ tdeeSource: 'provided', tdeeKcal: 2290, origin: 'plan' });
    // Read back, the page keeps the measured TDEE and the proposal is closed.
    expect(reviewView(row(), { tdeeKcal: target.tdee_kcal!, measured: true }, TODAY)).toMatchObject({ kind: 'note', note: { key: 'accepted' } });
  });

  it('the same goal as before', () => {
    expect(goal).toEqual({ user_id: 'user-1', goal_type: 'lose_fat', pace: 'medium', target_weight_kg: 72, effective_from: TODAY, target_date: '2027-06-30' });
  });

  it('a plan on the formula is not marked as measured; maintain has no target weight', () => {
    const keep = { ...saved, goal: 'maintain' as const };
    const rows = planRows('user-1', { input: keep, plan: nutrition.planSummary(keep), today: TODAY });
    expect(rows.target.explanation).toMatchObject({ tdeeSource: 'formula' });
    expect(rows.goal.target_weight_kg).toBeNull();
    expect(rows.goal).not.toHaveProperty('target_date');
  });
});

describe('sentences', () => {
  const NOTES: ReviewNote[] = [
    { key: 'accepted' },
    { key: 'declined' },
    { key: 'outdated' },
    { key: 'expired' },
    { key: 'within_margin' },
    { key: 'bounded' },
    { key: 'declined_recently' },
    { key: 'at_floor' },
    { key: 'eating_under_target' },
    { key: 'too_few_logged_days', loggedDays: 11 },
    { key: 'too_few_logged_days', loggedDays: null },
    { key: 'not_enough_data', weighIns: 2, loggedDays: 6, learningDays: 9 },
    { key: 'not_enough_data', weighIns: null, loggedDays: null, learningDays: null },
  ];
  /** A finished sentence: no missing key, no unfilled "{{…}}", no "null". */
  const finished = (s: string) => /[.!]$/.test(s) && !/\{\{|review\.[a-z]|null|undefined|NaN/.test(s);

  it.each(['vi', 'en'] as const)('every reason has its own finished sentence (%s)', async (lng) => {
    const { t, f } = await makeT(lng);
    const texts = NOTES.map((n) => reviewNoteText(n, t, f));
    expect(texts.filter((s) => !finished(s))).toEqual([]);
    expect(new Set(texts).size).toBe(NOTES.length);
    for (const over of [{}, { tdee_proposed_kcal: 2550, tdee_estimated_kcal: 2700 }, { margin_kcal: null }]) {
      const offer = reviewOffer(proposalOf(over), saved, 1960);
      const said = [reviewWhyText(offer.proposal, t, f), reviewFactsText(offer.proposal, t)!, reviewUnchangedText(offer, t, f)];
      expect(said.filter((s) => !finished(s))).toEqual([]);
    }
  });

  it('says what is missing in numbers', async () => {
    const { t, f } = await makeT('vi');
    const text = (n: ReviewNote) => reviewNoteText(n, t, f);
    expect(text({ key: 'not_enough_data', weighIns: 2, loggedDays: 6, learningDays: null })).toBe('chưa đủ dữ liệu. Trong 14 ngày: 2/4 lần cân, 6/10 ngày ghi ăn.');
    expect(text({ key: 'not_enough_data', weighIns: null, loggedDays: null, learningDays: 9 })).toBe('chưa đủ dữ liệu. Cần đủ 21 ngày kể từ lần cân đầu, hiện có 9.');
    expect(text({ key: 'too_few_logged_days', loggedDays: 11 })).toBe('app chỉ đề nghị hạ khi bạn ghi ăn ít nhất 12 trong 14 ngày. Lần này có 11 ngày.');
  });

  it('reports the last review in one line, or how reviews work', async () => {
    const view = reviewView(row({ status: 'no_change', reasons: ['within_margin'], tdee_proposed_kcal: null }), formula, TODAY);
    const { t, f } = await makeT('vi');
    expect(reviewLineText(view, t, f)).toBe('Lần xem gần nhất 3/1: mức calo hiện tại vẫn hợp.');
    expect(reviewLineText({ kind: 'none' }, t, f)).toBe('App xem lại mức calo tối Chủ nhật hằng tuần. Có đề nghị thì bạn quyết định.');
    const en = await makeT('en');
    expect(reviewLineText(view, en.t, en.f)).toMatch(/^Last review .*: your calorie target still fits\.$/);
  });

  it('explains the proposal in rounded numbers', async () => {
    const { t, f } = await makeT('vi');
    expect(reviewWhyText(proposalOf(), t, f)).toBe(
      'Cân nặng và phần ăn gần đây cho thấy bạn tiêu hao khoảng 2.290 kcal mỗi ngày (±60), thấp hơn mức 2.400 kcal đang dùng để tính.',
    );
    expect(reviewWhyText(proposalOf({ margin_kcal: null, tdee_estimated_kcal: 2512, tdee_proposed_kcal: 2510 }), t, f)).toContain('2.510 kcal mỗi ngày, cao hơn');
    expect(reviewFactsText(proposalOf(), t)).toBe('Dựa trên 9 lần cân và 13 ngày ghi ăn trong 14 ngày.');
    expect(reviewFactsText(proposalOf({ facts: {} }), t)).toBeNull();
  });
});
