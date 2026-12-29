import { addDays, datesBetween } from '../time';
import { emptyFact, fullFact } from './testData';
import type { WeekFact } from './weekFacts';
import {
  comparisonNote,
  isLowDay,
  looksComplete,
  meetingDue,
  meetingWeek,
  nextMeetingDate,
  weekComparison,
  weekDayStates,
  weekFinding,
  weekIsEnough,
  type CompareRow,
  type IntakeMark,
  type WeekFindingCode,
} from './weekReview';

// Monday 28 December to Sunday 3 January.
const MONDAY = '2026-12-28';
const SUNDAY = '2027-01-03';
const WEEK = { weekStart: MONDAY, weekEnd: SUNDAY };
const LAST_WEEK = { weekStart: '2026-12-21', weekEnd: '2026-12-27' };

describe('isLowDay (HLT-07)', () => {
  it('under half the resting energy, else under 40 % of the target, else under 800 kcal', () => {
    expect(isLowDay(799, { bmrKcal: 1600, targetKcal: 3000 })).toBe(true);
    expect(isLowDay(800, { bmrKcal: 1600, targetKcal: 3000 })).toBe(false);
    expect(isLowDay(799, { bmrKcal: null, targetKcal: 2000 })).toBe(true);
    expect(isLowDay(800, { bmrKcal: null, targetKcal: 2000 })).toBe(false);
    expect(isLowDay(799, { bmrKcal: null, targetKcal: null })).toBe(true);
    expect(isLowDay(800, { bmrKcal: null, targetKcal: null })).toBe(false);
    expect(isLowDay(790, { bmrKcal: 0, targetKcal: 0 })).toBe(true); // 0 = unknown
  });
});

describe('looksComplete (HLT-07)', () => {
  it('two meals and enough kcal for this person', () => {
    const day = (over: Partial<WeekFact>) => fullFact(MONDAY, { kcal: 1000, slots: ['lunch', 'dinner'], ...over });
    expect(looksComplete(day({}))).toBe(true);
    expect(looksComplete(day({ slots: ['dinner', 'dinner'] }))).toBe(false);
    expect(looksComplete(day({ kcal: null }))).toBe(false);
    expect(looksComplete(day({ kcal: 799 }))).toBe(false);
    expect(looksComplete(day({}), { bmrKcal: 2100, targetKcal: null })).toBe(false);
    expect(looksComplete(day({ kcal: 650 }), { bmrKcal: 1200, targetKcal: null })).toBe(true);
  });
});

describe('weekDayStates (HLT-07)', () => {
  const ctx = { today: SUNDAY, bmrKcal: 1600, targetKcal: 2000 };
  const state = (date: string, kcal: number | null, mark: IntakeMark | null = null) => weekDayStates([{ date, kcal, mark }], ctx)[0]!.state;

  it('asks about the days that look unfinished', () => {
    expect(state(MONDAY, 1900)).toBe('logged');
    expect(state(MONDAY, 620)).toBe('low');
    expect(state(MONDAY, null)).toBe('empty');
    expect(state(MONDAY, 0)).toBe('empty');
  });

  it('an answer ends the question; "I did eat little" needs food', () => {
    expect(state(MONDAY, 620, 'skip')).toBe('skipped');
    expect(state(MONDAY, null, 'skip')).toBe('skipped');
    expect(state(MONDAY, 620, 'complete')).toBe('confirmed');
    expect(state(MONDAY, null, 'complete')).toBe('empty');
  });

  it('today is never a question, tomorrow is not there yet', () => {
    expect(state(SUNDAY, null)).toBe('today');
    expect(state(SUNDAY, 300)).toBe('today');
    expect(state(SUNDAY, 1500)).toBe('logged');
    expect(state(SUNDAY, 300, 'complete')).toBe('confirmed');
    expect(state(addDays(SUNDAY, 1), null)).toBe('future');
  });

  it('keeps the days in order with their kcal', () => {
    const days = datesBetween(MONDAY, SUNDAY).map((date, i) => ({ date, kcal: i === 3 ? 620 : i === 4 ? null : 1900, mark: null }));
    expect(weekDayStates(days, ctx).map((d) => d.state)).toEqual(['logged', 'logged', 'logged', 'low', 'empty', 'logged', 'logged']);
    expect(weekDayStates(days, ctx)[3]).toEqual({ date: '2026-12-31', state: 'low', kcal: 620 });
  });
});

describe('weekIsEnough', () => {
  it('4 days of food, whether the user weighed in or not', () => {
    expect(weekIsEnough({ loggedDays: 4 })).toBe(true);
    expect(weekIsEnough({ loggedDays: 3 })).toBe(false);
  });
});

describe('the weekly meeting (HLT-07): when', () => {
  it('Sunday is about this week, Monday to Wednesday about the last one', () => {
    expect(meetingWeek(SUNDAY)).toEqual(WEEK);
    for (const d of ['2027-01-04', '2027-01-05', '2027-01-06']) expect(meetingWeek(d)).toEqual(WEEK);
    for (const d of ['2027-01-07', '2027-01-08', '2027-01-09']) expect(meetingWeek(d)).toBeNull();
    expect(meetingWeek(MONDAY)).toEqual(LAST_WEEK);
  });

  const due = (today: string, nowMin: number, over: { planStart?: string | null; doneWeeks?: string[] } = {}) =>
    meetingDue({ today, nowMin, planStart: '2026-12-09', doneWeeks: [], ...over });

  it('is due from Sunday 17:00 to Wednesday night, once', () => {
    expect(due(SUNDAY, 17 * 60 - 1)).toBeNull();
    expect(due(SUNDAY, 17 * 60)).toEqual(WEEK);
    expect(due('2027-01-04', 0)).toEqual(WEEK);
    expect(due('2027-01-06', 1439)).toEqual(WEEK);
    expect(due('2027-01-07', 600)).toBeNull();
    expect(due(SUNDAY, 1200, { doneWeeks: [MONDAY] })).toBeNull();
    expect(due(SUNDAY, 1200, { doneWeeks: ['2026-12-21'] })).toEqual(WEEK);
  });

  it('needs a plan, and week 1 of it', () => {
    expect(due(SUNDAY, 1200, { planStart: null })).toBeNull();
    expect(due(SUNDAY, 1200, { planStart: '2026-12-31' })).toEqual(WEEK); // Thursday: this is week 1
    expect(due(SUNDAY, 1200, { planStart: '2027-01-01' })).toBeNull(); // Friday: week 1 starts tomorrow
    expect(due('2027-01-05', 600, { planStart: '2027-01-04' })).toBeNull(); // last week was before the plan
  });

  const next = (today: string, over: { planStart?: string; doneWeeks?: string[] } = {}) =>
    nextMeetingDate({ today, planStart: '2026-12-09', doneWeeks: [], ...over });

  it('the next one is the coming Sunday, today included until it is done', () => {
    expect(next(MONDAY)).toBe(SUNDAY);
    expect(next(SUNDAY)).toBe(SUNDAY);
    expect(next(SUNDAY, { doneWeeks: [MONDAY] })).toBe('2027-01-10');
    expect(next('2027-01-05', { doneWeeks: [MONDAY] })).toBe('2027-01-10');
  });

  it('a plan that starts late in the week has its first one after a whole week', () => {
    expect(next('2027-01-01', { planStart: '2027-01-01' })).toBe('2027-01-10');
    expect(next(SUNDAY, { planStart: '2027-01-01' })).toBe('2027-01-10');
    expect(next('2026-12-31', { planStart: '2026-12-31' })).toBe(SUNDAY);
  });
});

describe('weekComparison (HLT-07)', () => {
  const days = (monday: string, make: (date: string, i: number) => WeekFact): WeekFact[] => datesBetween(monday, addDays(monday, 6)).map(make);
  const none = (monday: string) => days(monday, (d) => emptyFact(d));
  type Input = Parameters<typeof weekComparison>[0];
  const compare = (over: Partial<Input>): CompareRow[] =>
    weekComparison({ facts: none(MONDAY), previous: none('2026-12-21'), goal: 'lose_fat', trendNowKg: null, trendBeforeKg: null, trendFirstKg: null, lift: null, ...over });
  const row = (code: CompareRow['code'], over: Partial<Input>) => compare(over).find((r) => r.code === code);

  it('says nothing about what was not logged', () => {
    expect(compare({})).toEqual([]);
    expect(compare({ facts: [], previous: [] })).toEqual([]);
  });

  it('lift, weight, protein, sleep, workouts, in this order', () => {
    const rows = compare({
      facts: days(MONDAY, (d, i) => fullFact(d, { workouts: i < 4 ? 1 : 0, sleepMin: 425, proteinG: i < 4 ? 140 : 90 })),
      previous: days('2026-12-21', (d, i) => fullFact(d, { workouts: i < 3 ? 1 : 0, sleepMin: 405, proteinG: i < 3 ? 140 : 90 })),
      trendNowKg: 68.3,
      trendBeforeKg: 68.8,
      trendFirstKg: 70,
      lift: { slug: 'lat_pulldown', metric: 'load', now: 50, before: 47.5, first: 45 },
    });
    expect(rows).toEqual([
      { code: 'lift', now: 50, before: 47.5, first: 45, tone: 'better', lift: { slug: 'lat_pulldown', metric: 'load' } },
      { code: 'weight', now: 68.3, before: 68.8, first: 70, tone: 'better' },
      { code: 'protein_days', now: 4, before: 3, first: null, tone: 'better' },
      { code: 'sleep', now: 425, before: 405, first: null, tone: 'better' },
      { code: 'workouts', now: 4, before: 3, first: null, tone: 'better' },
    ]);
  });

  it('weight: what is better depends on the goal', () => {
    const tone = (goal: Input['goal'], now: number, before: number | null = 70) => row('weight', { goal, trendNowKg: now, trendBeforeKg: before })?.tone;
    expect([69.8, 69.9, 70, 70.1, 70.2].map((kg) => tone('lose_fat', kg))).toEqual(['better', 'same', 'same', 'same', 'worse']);
    expect([69.8, 70.2].map((kg) => tone('recomp', kg))).toEqual(['better', 'worse']);
    expect([69.8, 69.9, 70.1, 70.2].map((kg) => tone('gain_muscle', kg))).toEqual(['worse', 'same', 'same', 'better']);
    expect([69.4, 69.5, 70.5, 70.6].map((kg) => tone('maintain', kg))).toEqual(['worse', 'same', 'same', 'worse']);
    expect(tone(null, 69)).toBe('neutral');
    expect(tone('lose_fat', 69, null)).toBe('neutral');
  });

  it('judges the weight that is shown, to 0.1 kg', () => {
    expect(row('weight', { trendNowKg: 68.34, trendBeforeKg: 68.26 })).toMatchObject({ now: 68.3, before: 68.3, tone: 'same' });
    expect(row('weight', { trendNowKg: 68.94, trendBeforeKg: 69.06 })).toMatchObject({ now: 68.9, before: 69.1, tone: 'better' });
  });

  it('protein: counted only when a day with a target was logged', () => {
    const one = (over: Partial<WeekFact>) => days(MONDAY, (d, i) => (i === 0 ? fullFact(d, over) : emptyFact(d)));
    expect(row('protein_days', { facts: one({ proteinG: 60 }) })).toMatchObject({ now: 0, before: null, tone: 'neutral' });
    expect(row('protein_days', { facts: one({ proteinTargetG: null }) })).toBeUndefined();
    expect(row('protein_days', { facts: one({}), previous: one({ proteinG: 60 }) })).toMatchObject({ now: 1, before: 0, tone: 'better' });
  });

  it('sleep: an average needs 3 nights, 10 minutes is the same', () => {
    const nights = (n: number, sleepMin: number) => days(MONDAY, (d, i) => emptyFact(d, i < n ? { sleepMin } : {}));
    expect(row('sleep', { facts: nights(2, 420) })).toBeUndefined();
    expect(row('sleep', { facts: nights(3, 420), previous: nights(2, 300) })).toMatchObject({ now: 420, before: null, tone: 'neutral' });
    const tone = (now: number) => row('sleep', { facts: nights(4, now), previous: nights(4, 420) })?.tone;
    expect([409, 410, 430, 431].map(tone)).toEqual(['worse', 'same', 'same', 'better']);
  });

  it('workouts: zero is an answer, unless the user never trains or was not here yet', () => {
    const week = (workouts: number) => days(MONDAY, (d, i) => fullFact(d, { workouts: i < workouts ? 1 : 0 }));
    expect(row('workouts', { facts: week(0), previous: week(2) })).toMatchObject({ now: 0, before: 2, tone: 'worse' });
    expect(row('workouts', { facts: week(2), previous: week(0) })).toMatchObject({ now: 2, before: 0, tone: 'better' });
    expect(row('workouts', { facts: week(2) })).toMatchObject({ now: 2, before: null, tone: 'neutral' }); // nothing logged the week before
    expect(row('workouts', { facts: week(0), previous: week(0) })).toBeUndefined();
    const twice = days(MONDAY, (d, i) => fullFact(d, { workouts: i === 0 ? 2 : 0 }));
    expect(row('workouts', { facts: twice })).toMatchObject({ now: 1 }); // days, as the weekly task counts them
    expect(row('workouts', { facts: none(MONDAY), previous: week(3) })).toBeUndefined();
  });

  it('the first week of the plan is shown by the same rules, and never judged', () => {
    const week = (monday: string, met: number, sleepMin: number, nights = 7) =>
      days(monday, (d, i) => fullFact(d, { proteinG: i < met ? 140 : 60, workouts: i < met ? 1 : 0, sleepMin: i < nights ? sleepMin : null }));
    const weeks = { facts: week(MONDAY, 4, 425), previous: week('2026-12-21', 3, 405) };
    const first = (firstWeek: Input['firstWeek']) => compare({ ...weeks, firstWeek }).map((r) => [r.code, r.first]);
    expect(first(week('2026-12-07', 1, 380))).toEqual([['protein_days', 1], ['sleep', 380], ['workouts', 1]]);
    expect(first(week('2026-12-07', 0, 380, 2))).toEqual([['protein_days', 0], ['sleep', null], ['workouts', 0]]); // two nights are no average
    for (const unknown of [none('2026-12-07'), null, undefined]) expect(first(unknown)).toEqual([['protein_days', null], ['sleep', null], ['workouts', null]]);
    // Better than last week, although the first week was better still.
    expect(compare({ ...weeks, firstWeek: week('2026-12-07', 7, 480) }).map((r) => r.tone)).toEqual(['better', 'better', 'better']);
  });

  it('a lift without an earlier value is not judged', () => {
    const lift = { slug: 'plank', metric: 'time' as const, now: 60, before: null, first: null };
    expect(row('lift', { lift })).toMatchObject({ now: 60, before: null, tone: 'neutral', lift: { slug: 'plank', metric: 'time' } });
    expect(row('lift', { lift: { ...lift, before: 60 } })?.tone).toBe('same');
    expect(row('lift', { lift: { ...lift, before: 70 } })?.tone).toBe('worse');
  });
});

describe('comparisonNote (HLT-07)', () => {
  const r = (code: CompareRow['code'], tone: CompareRow['tone']): CompareRow => ({ code, now: 1, before: 1, first: null, tone });

  it('says the best thing that is true', () => {
    expect(comparisonNote([r('lift', 'better'), r('weight', 'better')], 'lose_fat')).toBe('strength_up_weight_down');
    expect(comparisonNote([r('lift', 'better'), r('weight', 'better')], 'recomp')).toBe('strength_up_weight_down');
    expect(comparisonNote([r('lift', 'better'), r('weight', 'worse')], 'lose_fat')).toBe('strength_up');
    expect(comparisonNote([r('lift', 'worse'), r('weight', 'better')], 'lose_fat')).toBe('weight_on_course');
    expect(comparisonNote([r('weight', 'worse'), r('protein_days', 'better'), r('sleep', 'better')], 'lose_fat')).toBe('protein_up');
    expect(comparisonNote([r('protein_days', 'same'), r('sleep', 'better')], 'lose_fat')).toBe('sleep_up');
    expect(comparisonNote([r('workouts', 'better'), r('sleep', 'neutral')], 'lose_fat')).toBe('nothing_yet');
    expect(comparisonNote([], null)).toBe('nothing_yet');
  });

  it('weight up while building muscle is on course, not "weight down"', () => {
    expect(comparisonNote([r('lift', 'better'), r('weight', 'better')], 'gain_muscle')).toBe('strength_up');
    expect(comparisonNote([r('weight', 'better')], 'gain_muscle')).toBe('weight_on_course');
  });

  it('keeping the weight: the same is on course, for another goal it is not', () => {
    expect(comparisonNote([r('weight', 'same')], 'maintain')).toBe('weight_on_course');
    expect(comparisonNote([r('weight', 'same')], 'lose_fat')).toBe('nothing_yet');
    expect(comparisonNote([r('weight', 'worse')], 'maintain')).toBe('nothing_yet');
  });
});

describe('weekFinding (HLT-07, PRG-10)', () => {
  const FROM = '2026-11-02'; // a Monday
  /** `weeks` weeks of complete days; the kcal go up and down by 100 so that there is something to compare with. */
  const weeks = (n: number, make: (weekday: number, i: number) => Partial<WeekFact>): WeekFact[] =>
    Array.from({ length: n * 7 }, (_, i) =>
      fullFact(addDays(FROM, i), { kcal: 1900 + (i % 2) * 200, workouts: 0, sleepMin: null, ...make((i % 7) + 1, i) }),
    );
  /** Days without the pattern are 1900 or 2100 kcal: the mean of the others is about 2000. */
  const more = (i: number, by: number): number => 1900 + (i % 2) * 200 + by;

  it('finds nothing in too few days, or in days that are all alike', () => {
    expect(weekFinding([])).toBeNull();
    expect(weekFinding(weeks(6, () => ({})))).toBeNull();
    expect(weekFinding(weeks(2, (d, i) => (d >= 6 ? { kcal: more(i, 600) } : {})))).toBeNull(); // 4 weekend days
  });

  it('eating more at the weekend', () => {
    expect(weekFinding(weeks(4, (d) => (d >= 6 ? { kcal: 2500 } : { kcal: 2000 + (d % 2) * 100 })))).toEqual({
      code: 'weekend_kcal',
      a: { mean: 2500, days: 8 },
      b: { mean: 2060, days: 20 },
      certainty: 'good',
    });
    // Three weeks: the same difference, too few weekend days to be sure.
    expect(weekFinding(weeks(3, (d) => (d >= 6 ? { kcal: 2500 } : { kcal: 2000 + (d % 2) * 100 })))).toMatchObject({ a: { days: 6 }, certainty: 'medium' });
  });

  it('eating less at the weekend is not a finding', () => {
    expect(weekFinding(weeks(6, (d) => (d >= 6 ? { kcal: 1500 } : {})))).toBeNull();
  });

  it('eating more after a short night: the night that ended that morning', () => {
    const facts = weeks(6, (d, i) => (d === 2 || d === 4 ? { sleepMin: 389, kcal: more(i, 400) } : { sleepMin: 390 }));
    expect(weekFinding(facts)).toMatchObject({ code: 'sleep_kcal', a: { mean: 2400, days: 12 }, b: { mean: 2000, days: 30 }, certainty: 'good' });
    // Eating less after a short night is not what this is about (the weekend is higher then, so leave that out).
    const less = weeks(6, (d, i) => (d === 2 || d === 4 ? { sleepMin: 300, kcal: more(i, -400) } : { sleepMin: 450 }));
    expect(weekFinding(less, { exclude: ['weekend_kcal'] })).toBeNull();
  });

  it('a day with an unknown night is in neither group', () => {
    const facts = weeks(6, (d, i) => (d === 2 || d === 4 ? { sleepMin: 330, kcal: more(i, 400) } : d === 1 ? {} : { sleepMin: 450 }));
    expect(weekFinding(facts)).toMatchObject({ code: 'sleep_kcal', b: { days: 24 } });
  });

  it('protein on training days, more or less', () => {
    const facts = (onTraining: number) => weeks(6, (d) => ({ workouts: d === 1 || d === 3 || d === 5 ? 1 : 0, proteinG: (d === 1 || d === 3 || d === 5 ? onTraining : 110) + (d % 2 === 0 ? 5 : -5) }));
    expect(weekFinding(facts(140))).toMatchObject({ code: 'training_protein', a: { mean: 135, days: 18 }, b: { days: 24 } });
    expect(weekFinding(facts(90))).toMatchObject({ code: 'training_protein', a: { mean: 85, days: 18 } });
    expect(weekFinding(facts(120))).toBeNull(); // under 15 g
  });

  it('sleep after training: the night that follows, not the one before', () => {
    // Trains on Monday and Thursday and sleeps longer into Tuesday and Friday.
    const facts = weeks(6, (d) => ({ workouts: d === 1 || d === 4 ? 1 : 0, sleepMin: d === 2 || d === 5 ? 460 : 415 + (d % 2) * 10 }));
    expect(weekFinding(facts)).toMatchObject({ code: 'training_sleep', a: { mean: 460, days: 12 }, certainty: 'good' });
  });

  it('several hold: the clearest one', () => {
    const facts = weeks(6, (d, i) => {
      const trains = d === 1 || d === 3 || d === 5;
      return { workouts: trains ? 1 : 0, proteinG: (trains ? 160 : 110) + (i % 2), kcal: more(i * 3, d >= 6 ? 220 : 0) };
    });
    expect(weekFinding(facts)?.code).toBe('training_protein');
    expect(weekFinding(facts, { exclude: ['training_protein'] })?.code).toBe('weekend_kcal');
    expect(weekFinding(facts, { exclude: ['training_protein', 'weekend_kcal'] })).toBeNull();
  });

  it('days that look unfinished do not count', () => {
    // Half of the weekend was logged as one snack: that is a gap in the log, not a small appetite.
    const facts = weeks(6, (d, i) => (d === 6 ? { kcal: 2500 } : d === 7 ? { kcal: 300, slots: ['snack'] } : { kcal: more(i, 0) }));
    expect(weekFinding(facts)).toMatchObject({ code: 'weekend_kcal', a: { mean: 2500, days: 6 } });
    // The caller may know better, e.g. from the marks of the user.
    const confirmed = facts.filter((f) => f.kcal === 300).map((f) => f.date);
    expect(weekFinding(facts, { completeDay: (f) => looksComplete(f) || confirmed.includes(f.date) })).toBeNull();
    // Two slots and enough kcal are needed.
    for (const day of [{ slots: ['dinner'] as const }, { kcal: 799 }, { kcal: null }]) {
      expect(weekFinding(weeks(6, (d) => (d >= 6 ? { kcal: 2500, ...day } : {})))).toBeNull();
    }
  });

  it('a difference that is too small to matter is left out, however regular', () => {
    expect(weekFinding(weeks(8, (d) => ({ kcal: d >= 6 ? 2149 : 2000 })))).toBeNull();
    expect(weekFinding(weeks(8, (d) => ({ kcal: d >= 6 ? 2150 : 2000 })))).toMatchObject({ code: 'weekend_kcal', certainty: 'good' });
  });

  it('a large difference that is not regular is left out', () => {
    // Five weekend days of which one was a feast.
    const facts = weeks(4, (d, i) => (d >= 6 ? { kcal: i === 5 ? 4200 : 1950 } : {})).filter((f, i) => i < 21 || i % 7 < 5);
    expect(weekFinding(facts)).toBeNull();
  });

  it('answers with the code only, for the list of what the user said no to', () => {
    const all: WeekFindingCode[] = ['sleep_kcal', 'weekend_kcal', 'training_protein', 'training_sleep'];
    expect(weekFinding(weeks(6, (d) => (d >= 6 ? { kcal: 2500 } : {})), { exclude: all })).toBeNull();
  });
});
