/**
 * The weekly finding on simulated people whose pattern is known (HLT-07, PRG-10). A finding that
 * shows up for people without any pattern would teach the user things that are not true, so this file
 * decides whether the limits in `weekFinding` may be used.
 */
import { addDays } from '../time';
import { fullFact } from './testData';
import type { WeekFact } from './weekFacts';
import { weekFinding, type WeekFinding, type WeekFindingCode } from './weekReview';

/** Six weeks from a Monday. */
const DAYS = Array.from({ length: 42 }, (_, i) => addDays('2026-11-02', i));
/** With 200 people 5 % cannot be told from 7 %. */
const PEOPLE = 1000;
const CODES: readonly WeekFindingCode[] = ['sleep_kcal', 'weekend_kcal', 'training_protein', 'training_sleep'];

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

/** What really happens in this person's life; nothing by default. */
interface Pattern {
  /** kcal more after a night under 6 h 30. */
  afterShortNight?: number;
  /** kcal more on Saturday and Sunday. */
  weekend?: number;
  /** Protein (g) more on training days. */
  trainingProtein?: number;
  /** Minutes of sleep more in the night after training. */
  trainingSleep?: number;
}

/**
 * Six weeks: kcal ± 300, protein ± 28 g, sleep about 6 h 50 ± 50 min, 2 to 4 workouts a week. A
 * part of each swing lasts into the next day. One day or night in six was not logged.
 */
function live(seed: number, p: Pattern): WeekFact[] {
  const r = random(seed * 7919);
  const gauss = () => Math.sqrt(-2 * Math.log(1 - r())) * Math.cos(2 * Math.PI * r());
  const trainingDays = [1, 3, 5, 6].slice(0, 2 + Math.floor(r() * 3));
  const lasts = 0.3 * r();
  let appetite = 0;
  let rest = 0;
  let trainedYesterday = false;
  return DAYS.map((date, i) => {
    const weekday = (i % 7) + 1;
    appetite = lasts * appetite + Math.sqrt(1 - lasts ** 2) * gauss();
    rest = lasts * rest + Math.sqrt(1 - lasts ** 2) * gauss();
    const sleepMin = Math.round(410 + 50 * rest + (trainedYesterday ? (p.trainingSleep ?? 0) : 0));
    const trains = trainingDays.includes(weekday) && r() < 0.9;
    trainedYesterday = trains;
    const kcal = 2000 + 300 * appetite + (sleepMin < 390 ? (p.afterShortNight ?? 0) : 0) + (weekday >= 6 ? (p.weekend ?? 0) : 0);
    const proteinG = 110 + 14 * appetite + 24 * gauss() + (trains ? (p.trainingProtein ?? 0) : 0);
    return fullFact(date, { kcal: r() < 1 / 6 ? null : kcal, sleepMin: r() < 1 / 6 ? null : sleepMin, proteinG, workouts: trains ? 1 : 0 });
  });
}

const people = (p: Pattern): WeekFact[][] => Array.from({ length: PEOPLE }, (_, i) => live(i + 1, p));
const share = (found: readonly (WeekFinding | null)[], ok: (f: WeekFinding) => boolean = () => true): number =>
  found.filter((f) => f !== null && ok(f)).length / PEOPLE;
/** What the finding would be when only this code is looked at. */
const only = (facts: readonly WeekFact[], code: WeekFindingCode): WeekFinding | null => weekFinding(facts, { exclude: CODES.filter((c) => c !== code) });

describe('weekFinding on simulated people', () => {
  const plain = people({});

  // Measured with 8,000 people and 4 to 8 weeks: 3.5–6.4 %.
  it.each(CODES)('%s: about 1 in 20 people without a pattern are told about one', (code) => {
    expect(share(plain.map((facts) => only(facts, code)))).toBeLessThan(0.07);
  });

  // Measured with 8,000 people: 19 % and 4 %.
  it('four chances to be wrong: about 1 in 5 people without a pattern are told something, 1 in 25 for "good"', () => {
    const found = plain.map((facts) => weekFinding(facts));
    expect(share(found)).toBeLessThan(0.22);
    expect(share(found, (f) => f.certainty === 'good')).toBeLessThan(0.06);
  });

  // Each 1.2 times the swing from day to day. Of patterns half that size about 3 to 4 in 10 are found.
  it.each<[WeekFindingCode, Pattern]>([
    ['sleep_kcal', { afterShortNight: 360 }],
    ['weekend_kcal', { weekend: 360 }],
    ['training_protein', { trainingProtein: 33 }],
    ['training_sleep', { trainingSleep: 60 }],
  ])('%s: a clear pattern is found for most, and it is this one that is named', (code, pattern) => {
    const found = people(pattern).map((facts) => weekFinding(facts));
    expect(share(found, (f) => f.code === code && f.a.mean > f.b.mean)).toBeGreaterThan(0.75);
  });
});
