import { closeDay, createInitialCoachState, type CloseDayInput, type CoachState } from './closeDay';
import type { DayScoreData } from './dailyScore';
import { addDays } from './localDate';
import { computeHardStats } from './stats';
import { applyDayToStreak } from './streak';
import { perfectDay, record } from './testData';
import type { Quest } from './quests';
import type { Strictness } from './types';

// COA-09 rest mode: days inside a rest period are "held" – nothing is gained, nothing is lost.
const standard = { strictness: 'standard' as Strictness, freeDaysPerWeek: 1 };
const failDay: DayScoreData = { ...perfectDay(), nutrition: null, sleep: null };
const mon = '2026-11-09';

function input(localDate: string, score: DayScoreData, extra: Partial<CloseDayInput> = {}): CloseDayInput {
  return { localDate, settings: standard, score, weekPlan: { scheduledWorkouts: 0, hasActiveTasks: true }, ...extra };
}

/** Closes `days` perfect days from `start`, returning the state after them. */
function streakOf(days: number, start = mon, settings = standard): CoachState {
  let s = createInitialCoachState(start).state;
  for (let i = 0; i < days; i++) s = closeDay(s, { ...input(addDays(start, i), perfectDay()), settings }).state;
  return s;
}

describe('applyDayToStreak – rest mode', () => {
  const auto = { available: 1, autoShield: true };

  it('holds the streak on a failed rest day without spending a shield', () => {
    expect(applyDayToStreak({ streak: 12, bestStreak: 20 }, 'fail', auto, { restMode: true })).toEqual({
      streak: 12,
      bestStreak: 20,
      outcome: 'held',
      milestones: [],
      shieldUsed: false,
    });
  });

  it('does not extend the streak on a good rest day either (no milestone)', () => {
    expect(applyDayToStreak({ streak: 6, bestStreak: 6 }, 'excellent', auto, { restMode: true })).toMatchObject({
      streak: 6,
      outcome: 'held',
      milestones: [],
    });
  });

  it('keeps the old behaviour without the option', () => {
    expect(applyDayToStreak({ streak: 12, bestStreak: 20 }, 'fail', { available: 0, autoShield: true }).outcome).toBe('lost');
  });
});

describe('closeDay – rest mode', () => {
  it('keeps the streak and the shields through a sick week, then counts on from there', () => {
    let s = streakOf(5);
    const shields = s.shields;
    for (let i = 5; i < 12; i++) {
      const r = closeDay(s, input(addDays(mon, i), failDay, { restMode: true }));
      expect(r.events.map((e) => e.type)).toEqual(expect.arrayContaining(['rest_mode_day', 'streak_held']));
      expect(r.events.map((e) => e.type)).not.toEqual(expect.arrayContaining(['streak_lost', 'shield_used', 'day_scored']));
      expect(r.record.restMode).toBe(true);
      s = r.state;
    }
    expect(s).toMatchObject({ streak: 5, bestStreak: 5, lastStreakLostDate: null });
    // Only the monthly gift could change the wallet; no protect_streak spend.
    expect(s.shields).toBeGreaterThanOrEqual(shields);
    const back = closeDay(s, input(addDays(mon, 12), perfectDay()));
    expect(back.state.streak).toBe(6);
  });

  it('without rest mode the same failed days would break the streak', () => {
    let s = streakOf(5, mon, { strictness: 'hardcore', freeDaysPerWeek: 0 });
    s = closeDay(s, { ...input(addDays(mon, 5), failDay), settings: { strictness: 'hardcore', freeDaysPerWeek: 0 } }).state;
    expect(s.streak).toBe(0);
  });

  it('gives no XP, no ⭐ fragment, no badge and no boss hit on a rest day', () => {
    const s = streakOf(3);
    const r = closeDay(s, input(addDays(mon, 3), perfectDay(), { restMode: true }));
    expect(r.xpGained).toBe(0);
    expect(r.state.xp).toBe(s.xp);
    expect(r.state.shieldFragments).toBe(s.shieldFragments);
    expect(r.state.boss?.hits).toBe(s.boss?.hits);
    expect(r.state.badges).toEqual(s.badges);
    expect(r.events.map((e) => e.type)).not.toEqual(expect.arrayContaining(['excellent_day', 'boss_hit', 'badge_earned']));
  });

  it('does not evaluate quests (neither completed nor missed)', () => {
    const s = streakOf(2);
    const quests: Quest[] = [{ code: 'log_all_meals', stat: 'diet_discipline', xpReward: 20, params: {} }];
    const r = closeDay(s, input(addDays(mon, 2), perfectDay(), { restMode: true, quests }));
    expect(r.questResults).toEqual([]);
  });

  it('holds the Aura score and tier', () => {
    const s = streakOf(10);
    const r = closeDay(s, input(addDays(mon, 10), failDay, { restMode: true }));
    expect(r.state.auraScore).toBe(s.auraScore);
    expect(r.state.auraTier).toBe(s.auraTier);
    expect(r.events.map((e) => e.type)).not.toContain('aura_tier_down');
  });

  it('ignores a free-day request (no quota or shield spent)', () => {
    const s = streakOf(2);
    const r = closeDay(s, input(addDays(mon, 2), failDay, { restMode: true, freeDayRequest: 'shield' }));
    expect(r.record.freeDay).toBe('none');
    expect(r.ledger.filter((l) => l.reason === 'free_day')).toEqual([]);
  });

  it('a week with a rest day is not a perfect week', () => {
    let s = createInitialCoachState(mon).state;
    let last;
    for (let i = 0; i < 7; i++) {
      last = closeDay(s, input(addDays(mon, i), perfectDay(), { restMode: i === 2 }));
      s = last.state;
    }
    expect(last!.events.map((e) => e.type)).not.toContain('perfect_week');
  });
});

describe('stats skip rest-mode days', () => {
  it('a failed rest day does not lower the hard stats', () => {
    const good = [0, 1, 2].map((i) => record(addDays(mon, i)));
    const restDay = record(addDays(mon, 3), { loggedFullDay: false, proteinMet: false, waterMet: false }, {
      result: 'fail',
      total: 10,
      restMode: true,
    });
    const asOf = addDays(mon, 3);
    expect(computeHardStats([...good, restDay], asOf, 'standard')).toEqual(computeHardStats(good, asOf, 'standard'));
  });
});
