import { FIRST_WEEK_STEPS, firstWeekSteps } from './firstWeek';

describe('firstWeekSteps (ONB-06)', () => {
  const current = (done: Parameters<typeof firstWeekSteps>[0]) => firstWeekSteps(done).filter((s) => s.current).map((s) => s.step);

  it('starts with the first step', () => {
    const steps = firstWeekSteps({});
    expect(steps.map((s) => s.step)).toEqual([...FIRST_WEEK_STEPS]);
    expect(steps.every((s) => !s.done)).toBe(true);
    expect(current({})).toEqual(['first_food']);
  });

  it('points at the first gap, whatever was done after it', () => {
    expect(current({ first_food: true, first_checkin: true })).toEqual(['first_workout']);
    expect(current({ first_checkin: true, waist: true })).toEqual(['first_food']);
    expect(current({ first_food: true, first_checkin: false })).toEqual(['first_checkin']);
  });

  it('all done: nothing is current', () => {
    const all = Object.fromEntries(FIRST_WEEK_STEPS.map((s) => [s, true]));
    expect(current(all)).toEqual([]);
    expect(firstWeekSteps(all).every((s) => s.done)).toBe(true);
  });
});
