/**
 * The weekly review on simulated people whose true expenditure is known. The old rule passed all of
 * its example tests and still cut calories by mistake for 72–96 % of these people, so this file is
 * the one that decides whether the formula may be used (HLT-03).
 */
import { addDays } from '../time';
import { reviewTdee } from './adaptiveTdee';

const FROM = '2027-01-04';
const BURNS = 2600;
const DEFICIT = 500;
const PEOPLE = 60;
const DAILY = [0, 1, 2, 3, 4, 5, 6];
const THREE_A_WEEK = [0, 2, 4];

/** Mulberry32: the same people every run. */
function random(seed: number): () => number {
  let s = seed;
  return () => {
    s = (s + 0x6d2b79f5) | 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

interface Person {
  /** TDEE the app starts with; the truth is `BURNS`. */
  start: number;
  weighDays: readonly number[];
  /** Water lost in the first week (kg). */
  water?: number;
  /** Water swing over 28 days (± kg). */
  cycle?: number;
  /** Share of days without a food log. */
  skips?: number;
  /** One weigh-in in week 5 typed this many kg off. */
  typo?: number;
  /** From week 5 on, another scale that shows this many kg more. */
  newScale?: number;
}

/** Follows the target, accepts every proposal → error of the app's TDEE after each week. */
function live(seed: number, p: Person): number[] {
  const r = random(seed);
  const gauss = () => Math.sqrt(-2 * Math.log(1 - r())) * Math.cos(2 * Math.PI * r());
  const phase = r() * 2 * Math.PI;
  const weighIns: { date: string; weightKg: number }[] = [];
  const intake: { date: string; kcal: number | null }[] = [];
  const errors: number[] = [];
  let tdee = p.start;
  let tissue = 80;
  let swing = 0;
  let typo = p.typo ?? 0;
  for (let day = 0; day < 84; day++) {
    const date = addDays(FROM, day);
    // Day-to-day swing of about ±0.7 kg that lasts a few days (salt, carbs, gut content).
    swing = 0.6 * swing + 0.8 * 0.7 * gauss();
    if (p.weighDays.includes(day % 7)) {
      const water = (p.water ?? 0) * Math.exp(-day / 4) + (p.cycle ?? 0) * Math.sin(phase + (2 * Math.PI * day) / 28);
      weighIns.push({ date, weightKg: Math.round((tissue + swing + water + (day >= 30 ? typo + (p.newScale ?? 0) : 0)) * 10) / 10 });
      if (day >= 30) typo = 0;
    }
    const kcal = tdee - DEFICIT + 150 * gauss();
    intake.push({ date, kcal: r() < (p.skips ?? 0) ? null : kcal });
    tissue += (kcal - BURNS) / 7700;
    if (day % 7 === 6) {
      const review = reviewTdee({
        from: FROM, asOf: date, startTdeeKcal: p.start, currentTdeeKcal: tdee, targetKcal: tdee - DEFICIT, floorKcal: 1700, bmrKcal: 1700, weighIns, intake,
      });
      if (review.proposedTdeeKcal !== null) tdee = review.proposedTdeeKcal;
      errors.push(tdee - BURNS);
    }
  }
  return errors;
}

function outcome(p: Person) {
  const people = Array.from({ length: PEOPLE }, (_, i) => live(i + 1, p));
  const typicalError = (week: number) => people.reduce((s, e) => s + Math.abs(e[week - 1]!), 0) / PEOPLE;
  /** Share of people the app sent 150 kcal or more too low at some point. */
  const cutByMistake = people.filter((e) => Math.min(...e) <= -150).length / PEOPLE;
  return { typicalError, cutByMistake };
}

describe.each([
  ['weighing in daily', DAILY],
  ['weighing in 3 times a week', THREE_A_WEEK],
])('weekly review over 12 weeks, %s', (_, weighDays) => {
  it('leaves a right plan alone: under 50 kcal off after 8 weeks, almost nobody cut by mistake', () => {
    const r = outcome({ start: BURNS, weighDays });
    expect(r.typicalError(8)).toBeLessThan(50);
    expect(r.cutByMistake).toBeLessThanOrEqual(0.1);
  });

  it('is not fooled by a mistyped weight', () => {
    for (const typo of [-10, 10]) {
      const r = outcome({ start: BURNS, weighDays, typo });
      expect(r.typicalError(8)).toBeLessThan(50);
      expect(r.cutByMistake).toBeLessThanOrEqual(0.1);
    }
  });

  it('is rarely fooled by another scale that shows 2 kg more', () => {
    const r = outcome({ start: BURNS, weighDays, newScale: 2 });
    expect(r.typicalError(8)).toBeLessThan(60); // 260 when the jump counted as energy
    expect(r.cutByMistake).toBeLessThanOrEqual(0.3); // over 0.9 then
  });

  it('is not fooled by water lost in week 1, a monthly swing, or days without a log', () => {
    expect(outcome({ start: BURNS, weighDays, water: 1 }).cutByMistake).toBeLessThanOrEqual(0.05);
    expect(outcome({ start: BURNS, weighDays, cycle: 0.5 }).cutByMistake).toBeLessThanOrEqual(0.08);
    expect(outcome({ start: BURNS, weighDays, cycle: 1 }).cutByMistake).toBeLessThanOrEqual(0.15);
    const gaps = outcome({ start: BURNS, weighDays, skips: 0.2 });
    expect(gaps.cutByMistake).toBeLessThanOrEqual(0.05);
    expect(gaps.typicalError(8)).toBeLessThan(75);
  });

  // Slower than it could be: every change of weight might also come from another scale.
  it('corrects most of a plan that starts 300 kcal wrong within 12 weeks', () => {
    for (const start of [BURNS - 300, BURNS + 300]) {
      const r = outcome({ start, weighDays });
      expect(r.typicalError(8)).toBeLessThan(200);
      expect(r.typicalError(12)).toBeLessThan(90);
    }
  });
});
