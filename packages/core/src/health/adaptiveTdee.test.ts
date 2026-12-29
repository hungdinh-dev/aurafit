import { addDays, datesBetween } from '../time';
import {
  MAX_TDEE_STEP_KCAL,
  estimateExpenditure,
  isAdaptiveReviewDay,
  reviewTdee,
  type TdeeReviewInput,
} from './adaptiveTdee';

const from = '2026-11-02'; // Monday
const KCAL_PER_KG = 7700;

/** Someone who burns `burns`, eats `eats` and weighs in every morning, without any noise. */
function person({ days, burns, eats, start, target = eats }: { days: number; burns: number; eats: number; start: number; target?: number }): TdeeReviewInput {
  const dates = datesBetween(from, addDays(from, days - 1));
  return {
    from,
    asOf: dates[dates.length - 1]!,
    startTdeeKcal: start,
    currentTdeeKcal: start,
    targetKcal: target,
    floorKcal: 1700,
    intake: dates.map((date) => ({ date, kcal: eats })),
    weighIns: dates.map((date, i) => ({ date, weightKg: 80 + (i * (eats - burns)) / KCAL_PER_KG })),
  };
}

describe('estimateExpenditure (HLT-03)', () => {
  it('finds what the user burns from food and weight', () => {
    for (const burns of [2300, 2600, 2900]) {
      const e = estimateExpenditure(person({ days: 84, burns, eats: 2100, start: 2600 }))!;
      expect(Math.abs(e.tdeeKcal - burns)).toBeLessThan(45);
    }
  });

  it('gets surer as days go by', () => {
    const sd = [14, 28, 56, 84].map((days) => estimateExpenditure(person({ days, burns: 2600, eats: 2100, start: 2600 }))!.sdKcal);
    expect([...sd].sort((a, b) => b - a)).toEqual(sd);
    expect(sd[0]).toBeGreaterThan(200);
    expect(sd[3]).toBeLessThan(90);
  });

  it('a day that was not logged, or only partly, is not a day without food', () => {
    const p = person({ days: 70, burns: 2600, eats: 2100, start: 2600 });
    const gaps = (kcal: number | null) => ({ ...p, bmrKcal: 1700, intake: p.intake.map((d, i) => (i % 5 === 2 ? { ...d, kcal } : d)) });
    const missing = estimateExpenditure(gaps(null))!.tdeeKcal;
    expect(Math.abs(missing - 2600)).toBeLessThan(80);
    expect(estimateExpenditure(gaps(0))!.tdeeKcal).toBe(missing);
    expect(estimateExpenditure(gaps(400))!.tdeeKcal).toBe(missing); // a coffee and a banana
  });

  it('a small day counts once the user confirms it (HLT-07)', () => {
    // Really eats 400 kcal every fifth day, and the weight follows.
    const p = person({ days: 70, burns: 2600, eats: 2100, start: 2600 });
    const eaten = p.intake.map((d, i) => ({ date: d.date, kcal: i % 5 === 2 ? 400 : 2100 }));
    let kg = 80;
    const weighIns = eaten.map((d) => {
      const weighIn = { date: d.date, weightKg: kg };
      kg += (d.kcal - 2600) / KCAL_PER_KG;
      return weighIn;
    });
    const estimate = (confirmed: boolean) =>
      estimateExpenditure({ ...p, bmrKcal: 1700, weighIns, intake: eaten.map((d) => (d.kcal === 400 ? { ...d, confirmed } : d)) })!.tdeeKcal;
    expect(Math.abs(estimate(true) - 2600)).toBeLessThan(45);
    // Read as a gap in the log, the lost weight looks like a faster metabolism.
    expect(estimate(false)).toBeGreaterThan(2750);
  });

  it('a confirmed day without food is still a day that was not logged', () => {
    const p = person({ days: 70, burns: 2600, eats: 2100, start: 2600 });
    const gaps = (kcal: number | null, confirmed?: boolean) => ({ ...p, bmrKcal: 1700, intake: p.intake.map((d, i) => (i % 5 === 2 ? { ...d, kcal, confirmed } : d)) });
    for (const kcal of [null, 0]) expect(estimateExpenditure(gaps(kcal, true))).toEqual(estimateExpenditure(gaps(null)));
  });

  it('one mistyped weight changes nothing; a new level that stays does not count as energy', () => {
    const p = person({ days: 70, burns: 2600, eats: 2100, start: 2600 });
    const right = estimateExpenditure(p)!.tdeeKcal;
    const with10 = (from: number, to: number) =>
      estimateExpenditure({ ...p, weighIns: p.weighIns.map((w, i) => (i >= from && i <= to ? { ...w, weightKg: w.weightKg + 10 } : w)) })!.tdeeKcal;
    expect(Math.abs(with10(40, 40) - right)).toBeLessThan(10); // typed 88 instead of 78
    expect(Math.abs(with10(0, 0) - right)).toBeLessThan(25); // the first one is wrong
    expect(Math.abs(with10(40, 69) - right)).toBeLessThan(40); // another scale
  });

  it('is null before the first weigh-in, and ignores data outside from … asOf', () => {
    const p = person({ days: 40, burns: 2600, eats: 2100, start: 2600 });
    expect(estimateExpenditure({ ...p, weighIns: [] })).toBeNull();
    const outside = [{ date: addDays(from, -3), weightKg: 60 }, { date: addDays(p.asOf, 2), weightKg: 60 }];
    expect(estimateExpenditure({ ...p, weighIns: [...p.weighIns, ...outside] })).toEqual(estimateExpenditure(p));
  });
});

describe('reviewTdee (HLT-03)', () => {
  it('Sunday is the review day', () => {
    expect(isAdaptiveReviewDay('2026-11-15')).toBe(true);
    expect(isAdaptiveReviewDay('2026-11-14')).toBe(false);
  });

  it('keeps the plan of someone who loses exactly as planned, every week', () => {
    // The old rule cut 150 kcal here in week 3 (it read the lag of the trend as a slower metabolism).
    for (let days = 21; days <= 84; days += 7) {
      expect(reviewTdee(person({ days, burns: 2600, eats: 2100, start: 2600 })).status).toBe('no_change');
    }
  });

  it('water lost in the first days of a plan is not fat', () => {
    const p = person({ days: 42, burns: 2600, eats: 2100, start: 2600 });
    const wet = { ...p, weighIns: p.weighIns.map((w, i) => ({ ...w, weightKg: w.weightKg + 1.5 * Math.exp(-i / 4) })) };
    expect(reviewTdee(wet).status).toBe('no_change');
  });

  it('another scale is not another metabolism', () => {
    const p = person({ days: 63, burns: 2600, eats: 2100, start: 2600 });
    for (const kg of [2, -2]) {
      for (const since of [30, 45, 58]) {
        const moved = { ...p, weighIns: p.weighIns.map((w, i) => (i >= since ? { ...w, weightKg: w.weightKg + kg } : w)) };
        expect(reviewTdee(moved).status).toBe('no_change');
      }
    }
    // It does not hide a plan that is really wrong.
    const wrong = person({ days: 70, burns: 2300, eats: 2100, start: 2700 });
    const moved = { ...wrong, weighIns: wrong.weighIns.map((w, i) => (i >= 40 ? { ...w, weightKg: w.weightKg + 2 } : w)) };
    expect(reviewTdee(moved)).toMatchObject({ status: 'proposed', proposedTdeeKcal: 2550 });
  });

  it('proposes less when the user burns clearly less than the plan says, one step at a time', () => {
    const r = reviewTdee(person({ days: 70, burns: 2300, eats: 2100, start: 2700 }));
    expect(r).toMatchObject({ status: 'proposed', currentTdeeKcal: 2700, proposedTdeeKcal: 2700 - MAX_TDEE_STEP_KCAL, reasons: ['step_limited'] });
    expect(r.estimatedTdeeKcal).toBeLessThan(2400);
    expect(r.marginKcal).toBeGreaterThan(0);
    expect(r.facts).toMatchObject({ weighIns: 14, loggedDays: 14, avgIntakeKcal: 2100, learningDays: 70, windowEnd: r.facts.windowEnd });
  });

  it('proposes more when the user burns clearly more', () => {
    const r = reviewTdee(person({ days: 70, burns: 2900, eats: 2100, start: 2500 }));
    expect(r).toMatchObject({ status: 'proposed', proposedTdeeKcal: 2650 });
  });

  it('says what is missing instead of guessing', () => {
    const p = person({ days: 70, burns: 2300, eats: 2100, start: 2700 });
    const last14 = addDays(p.asOf, -13);
    expect(reviewTdee(person({ days: 20, burns: 2300, eats: 2100, start: 2700 }))).toMatchObject({ status: 'not_enough_data', reasons: ['too_short'], estimatedTdeeKcal: null });
    const r = reviewTdee({
      ...p,
      weighIns: p.weighIns.filter((w, i) => w.date < last14 || i % 7 === 0),
      intake: p.intake.filter((d, i) => d.date < last14 || i % 2 === 0),
    });
    expect(r).toMatchObject({ status: 'not_enough_data', reasons: ['too_few_weigh_ins', 'too_few_logged_days'], proposedTdeeKcal: null });
    expect(r.facts).toMatchObject({ weighIns: 2, loggedDays: 7 });
  });

  it('never proposes less to someone who eats under the target, is at the floor, or skipped logging', () => {
    const p = person({ days: 70, burns: 2300, eats: 2100, start: 2700 });
    expect(reviewTdee({ ...p, targetKcal: 2250 })).toMatchObject({ status: 'held', reasons: ['eating_under_target'], proposedTdeeKcal: null });
    expect(reviewTdee({ ...p, floorKcal: 2100 })).toMatchObject({ status: 'held', reasons: ['at_floor'] });
    const skipped = p.intake.map((d, i) => (p.intake.length - i === 3 || p.intake.length - i === 6 || p.intake.length - i === 9 ? { ...d, kcal: null } : d));
    expect(reviewTdee({ ...p, intake: skipped })).toMatchObject({ status: 'held', reasons: ['too_few_logged_days'] });
    // The same gaps do not stop a proposal to eat more.
    const more = person({ days: 70, burns: 2900, eats: 2100, start: 2500 });
    expect(reviewTdee({ ...more, targetKcal: 2300, intake: more.intake.map((d, i) => (i % 5 === 1 ? { ...d, kcal: null } : d)) }).status).toBe('proposed');
  });

  it('stays within 1.1–2.5 × BMR and never turns a cut into a raise', () => {
    const p = person({ days: 70, burns: 2300, eats: 2100, start: 2700 });
    expect(reviewTdee({ ...p, bmrKcal: 2400 })).toMatchObject({ status: 'proposed', proposedTdeeKcal: 2640, reasons: ['step_limited', 'bounded'] });
    expect(reviewTdee({ ...p, bmrKcal: 2600 })).toMatchObject({ status: 'no_change', reasons: ['bounded'] });
  });

  it('rejects a TDEE that is not a positive number', () => {
    const p = person({ days: 30, burns: 2600, eats: 2100, start: 2600 });
    expect(() => reviewTdee({ ...p, currentTdeeKcal: 0 })).toThrow(RangeError);
    expect(() => estimateExpenditure({ ...p, startTdeeKcal: Number.NaN })).toThrow(RangeError);
  });
});
