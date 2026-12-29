import { addDays } from '../time';
import { PLAN_ROUND_WEEKS, PLAN_STAGE_WEEKS, planStart, planWeekOf, type GoalStart } from './planWeek';

const goal = (goalType: string, effectiveFrom: string, createdAt = `${effectiveFrom}T02:00:00+00:00`): GoalStart => ({ goalType, effectiveFrom, createdAt });

describe('planStart (PRG-07)', () => {
  it('is null without a goal in use', () => {
    expect(planStart([], '2026-12-29')).toBeNull();
    expect(planStart([goal('lose_fat', '2026-12-30')], '2026-12-29')).toBeNull();
  });

  it('editing the numbers of a goal does not restart the 12 weeks', () => {
    const edits = [goal('lose_fat', '2026-12-20'), goal('lose_fat', '2026-12-09'), goal('lose_fat', '2026-12-28')];
    expect(planStart(edits, '2026-12-29')).toBe('2026-12-09');
  });

  it('another goal starts again, also when it is an old one coming back', () => {
    const goals = [goal('lose_fat', '2026-09-01'), goal('maintain', '2026-11-02'), goal('lose_fat', '2026-12-09'), goal('lose_fat', '2026-12-15')];
    expect(planStart(goals, '2026-12-29')).toBe('2026-12-09');
    expect(planStart(goals, '2026-12-01')).toBe('2026-11-02'); // later rows do not exist yet
  });

  it('a goal that was replaced the same day was never in use', () => {
    const goals = [
      goal('lose_fat', '2026-12-01'),
      goal('lose_fat', '2026-12-10', '2026-12-10T03:05:00+00:00'),
      goal('maintain', '2026-12-10', '2026-12-10T03:00:00+00:00'),
    ];
    expect(planStart(goals, '2026-12-29')).toBe('2026-12-01');
    const switched = [goals[0]!, { ...goals[1]!, createdAt: '2026-12-10T02:55:00+00:00' }, goals[2]!];
    expect(planStart(switched, '2026-12-29')).toBe('2026-12-10');
  });
});

describe('planWeekOf (PRG-07)', () => {
  it('Monday to Thursday: week 1 is the calendar week of the start', () => {
    for (const start of ['2026-12-07', '2026-12-08', '2026-12-09', '2026-12-10']) {
      expect(planWeekOf(start, start)).toMatchObject({ firstMonday: '2026-12-07', round: 1, week: 1, firstWeek: true });
      expect(planWeekOf(start, '2026-12-13')).toMatchObject({ week: 1 });
      expect(planWeekOf(start, '2026-12-14')).toMatchObject({ week: 2, firstWeek: false });
    }
  });

  it('Friday to Sunday: week 1 starts the next Monday, the days before it count as week 1 too', () => {
    for (const start of ['2026-12-11', '2026-12-12', '2026-12-13']) {
      expect(planWeekOf(start, start)).toMatchObject({ firstMonday: '2026-12-14', week: 1, firstWeek: true, weekStart: '2026-12-07', weekEnd: '2026-12-13' });
      expect(planWeekOf(start, '2026-12-20')).toMatchObject({ week: 1, firstWeek: true, weekStart: '2026-12-14' });
      expect(planWeekOf(start, '2026-12-21')).toMatchObject({ week: 2 });
    }
  });

  it('describes the day: calendar week and weekday, across the new year', () => {
    expect(planWeekOf('2026-12-09', '2026-12-29')).toEqual({
      start: '2026-12-09',
      firstMonday: '2026-12-07',
      round: 1,
      week: 4,
      stage: 2,
      weekStart: '2026-12-28',
      weekEnd: '2027-01-03',
      dayOfWeek: 2,
      firstWeek: false,
    });
    expect(planWeekOf('2026-12-09', '2027-01-03')).toMatchObject({ week: 4, dayOfWeek: 7 });
  });

  it('goes through 3 stages, then starts another round', () => {
    const at = (week: number) => planWeekOf('2026-12-07', addDays('2026-12-07', (week - 1) * 7));
    const stages = Array.from({ length: PLAN_ROUND_WEEKS }, (_, i) => at(i + 1).stage);
    expect(stages).toEqual([1, 1, 2, 2, 2, 2, 3, 3, 3, 3, 3, 3]);
    expect(at(12)).toMatchObject({ round: 1, week: 12 });
    expect(at(13)).toMatchObject({ round: 2, week: 1, stage: 1, firstWeek: false });
    expect(at(24)).toMatchObject({ round: 2, week: 12 });
    expect(at(25)).toMatchObject({ round: 3, week: 1 });
  });

  it('a day before the start is week 1', () => {
    expect(planWeekOf('2026-12-09', '2026-11-20')).toMatchObject({ round: 1, week: 1, stage: 1, weekStart: '2026-11-16' });
  });

  it('the stages cover the round without a gap', () => {
    const weeks = Object.values(PLAN_STAGE_WEEKS).flatMap(({ from, to }) => Array.from({ length: to - from + 1 }, (_, i) => from + i));
    expect(weeks).toEqual(Array.from({ length: PLAN_ROUND_WEEKS }, (_, i) => i + 1));
  });
});
