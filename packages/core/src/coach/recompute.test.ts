import type { BossBattle } from './boss';
import { closeDay, createInitialCoachState, type CloseDayInput, type CoachState } from './closeDay';
import type { DayScoreData } from './dailyScore';
import { addDays, diffDays, weekStart } from './localDate';
import type { Quest } from './quests';
import {
  lateLogDeadline,
  openDays,
  recomputeDays,
  streakFromEvents,
  withStoredPlan,
  type RecomputeDay,
  type RecomputeResult,
  type StoredDay,
} from './recompute';
import { BACKFILL_DAYS } from './rules';
import { sumLedger } from './shields';
import { criteria, emptyDay, failedDay, perfectDay } from './testData';
import type { ShieldLedgerEntry, Strictness } from './types';

const mon = '2026-11-09';
const d = (i: number): string => addDays(mon, i);

/** The nightly job around the two pure functions: recompute the open days, then close one. */
class Nights {
  state: CoachState = createInitialCoachState(mon).state;
  readonly stored = new Map<string, StoredDay>();
  readonly bosses = new Map<string, BossBattle>();
  readonly ledger: ShieldLedgerEntry[] = [...createInitialCoachState(mon).ledger];
  readonly facts = new Map<string, DayScoreData>();
  readonly rest = new Set<string>();
  last: RecomputeResult | null = null;

  constructor(readonly strictness: Strictness = 'standard') {}

  /** What the user has logged for a day so far. */
  log(date: string, facts: DayScoreData): this {
    this.facts.set(date, facts);
    return this;
  }

  recompute(asOf: string, windowDays = BACKFILL_DAYS): RecomputeResult {
    const dates = [...this.stored.keys()].filter((x) => x <= asOf && diffDays(x, asOf) <= windowDays).sort();
    const before = [...this.stored.keys()].filter((x) => dates.length === 0 || x < dates[0]!).sort().at(-1);
    const r = recomputeDays(this.state, {
      asOf,
      streakBefore: before ? this.stored.get(before)!.streakAfter : 0,
      days: dates.map((x): RecomputeDay => ({
        stored: this.stored.get(x)!,
        score: this.facts.get(x) ?? emptyDay(),
        restMode: this.rest.has(x),
      })),
      bosses: [...new Set(dates.map(weekStart))].flatMap((w) => this.bosses.get(w) ?? []),
    });
    for (const x of r.days) {
      this.stored.set(x.localDate, {
        record: x.record,
        pillars: x.score.pillars,
        strictness: this.strictness,
        streakOutcome: x.streakOutcome,
        streakAfter: x.streakAfter,
        xp: x.xp,
        excellentRewarded: x.excellentRewarded,
      });
    }
    for (const b of r.bosses) this.bosses.set(b.weekStart, b);
    this.ledger.push(...r.ledger);
    this.state = r.state;
    this.last = r;
    return r;
  }

  close(date: string, extra: Partial<CloseDayInput> = {}): this {
    this.recompute(date);
    const r = closeDay(this.state, {
      localDate: date,
      settings: { strictness: this.strictness, freeDaysPerWeek: 1 },
      score: this.facts.get(date) ?? emptyDay(),
      restMode: this.rest.has(date),
      weekPlan: { scheduledWorkouts: 0, hasActiveTasks: true },
      ...extra,
    });
    this.stored.set(date, {
      record: r.record,
      pillars: r.score.pillars,
      strictness: this.strictness,
      streakOutcome: r.streakOutcome,
      streakAfter: r.state.streak,
      xp: r.xpGained,
      excellentRewarded: r.score.result === 'excellent' && !r.record.restMode,
    });
    if (r.state.boss) this.bosses.set(r.state.boss.weekStart, r.state.boss);
    this.ledger.push(...r.ledger);
    this.state = r.state;
    return this;
  }
}

const good = perfectDay();
const bad = failedDay();

describe('recomputeDays – a day logged late', () => {
  it('changes nothing when nothing was logged late', () => {
    const n = new Nights();
    for (let i = 0; i < 6; i++) n.log(d(i), i === 3 ? bad : good).close(d(i));
    const before = n.state;
    const r = n.recompute(d(6));
    expect(r.changed).toBe(false);
    expect(r.state).toBe(before);
    expect(r.days.map((x) => x.changed)).toEqual([false, false, false, false, false, false]);
    expect(r).toMatchObject({ ledger: [], bosses: [], newBadges: [], events: [] });
  });

  it('gives yesterday its score, its streak day and its XP the next morning', () => {
    const n = new Nights();
    n.log(d(0), good).close(d(0));
    n.close(d(1)); // Tuesday: nothing logged yet
    expect(n.stored.get(d(1))).toMatchObject({ streakOutcome: 'pending', streakAfter: 1, xp: 0 });
    expect(n.stored.get(d(1))!.record).toMatchObject({ result: 'incomplete', total: 0 });
    expect(n.state).toMatchObject({ streak: 1, xp: 100, shields: 1 });

    n.log(d(1), good).log(d(2), good).close(d(2));
    expect(n.stored.get(d(1))).toMatchObject({ streakOutcome: 'extended', streakAfter: 2, xp: 100 });
    expect(n.stored.get(d(1))!.record).toMatchObject({ result: 'excellent', total: 100 });
    expect(n.state).toMatchObject({ streak: 3, xp: 300 });
    // Three ⭐ days make a shield, as if everything had been logged in time.
    expect(n.state).toMatchObject({ shields: 2, shieldFragments: 0 });
    expect(sumLedger(n.ledger)).toEqual({ shields: 2, fragments: 0 });
  });

  it('brings back a streak that broke, and leaves the days after it in place', () => {
    const n = new Nights('hardcore');
    for (let i = 0; i < 3; i++) n.log(d(i), good).close(d(i));
    n.log(d(3), bad).close(d(3)); // Thursday: only part of the food was logged
    expect(n.state).toMatchObject({ streak: 0, lastStreakLostDate: d(3) });
    n.log(d(4), good).close(d(4));
    expect(n.state.streak).toBe(1);

    n.log(d(3), good).log(d(5), good).close(d(5));
    expect(n.last!.events).toContainEqual({ type: 'streak_restored', streak: 5, localDate: d(3) });
    expect(n.state).toMatchObject({ streak: 6, bestStreak: 6, lastStreakLostDate: null });
    expect([3, 4, 5].map((i) => n.stored.get(d(i))!.streakAfter)).toEqual([4, 5, 6]);
  });

  it('gives back the shield of a day that passes after all', () => {
    const n = new Nights();
    for (let i = 0; i < 2; i++) n.log(d(i), good).close(d(i));
    n.log(d(2), bad).close(d(2));
    expect(n.state).toMatchObject({ streak: 2, shields: 0 });
    n.log(d(2), { ...good, water: { ml: 1000, targetMl: 2500 } });
    const r = n.recompute(d(3));
    expect(r.events).toContainEqual({ type: 'shield_refunded', localDate: d(2) });
    expect(r.ledger).toContainEqual({ deltaShields: 1, deltaFragments: 0, reason: 'refund', localDate: d(2) });
    expect(n.state).toMatchObject({ streak: 3, shields: 1 });
    expect(n.stored.get(d(2))!.record.shieldUsed).toBe(false);
    expect(sumLedger(n.ledger)).toEqual({ shields: n.state.shields, fragments: n.state.shieldFragments });
  });
});

describe('recomputeDays – a day that is never logged', () => {
  it('holds the streak for 7 days, then spends a shield', () => {
    const n = new Nights();
    n.log(d(0), good).close(d(0));
    n.close(d(1));
    for (let i = 2; i <= BACKFILL_DAYS; i++) n.log(d(i), good).close(d(i));
    // Tuesday can be logged until the end of next Tuesday.
    expect(lateLogDeadline(d(1))).toBe(d(8));
    expect(n.state.streak).toBe(7);
    expect(n.ledger.filter((l) => l.reason === 'protect_streak')).toEqual([]);
    n.log(d(8), good).close(d(8));
    expect(n.stored.get(d(1))).toMatchObject({ streakOutcome: 'protected' });
    expect(n.stored.get(d(1))!.record).toMatchObject({ result: 'incomplete', shieldUsed: true });
    expect(n.state.streak).toBe(8);
    expect(n.ledger.filter((l) => l.reason === 'protect_streak')).toEqual([
      { deltaShields: -1, deltaFragments: 0, reason: 'protect_streak', localDate: d(1) },
    ]);
  });

  it('without a shield the streak starts again after that day', () => {
    const n = new Nights('hardcore');
    for (let i = 0; i < 4; i++) n.log(d(i), good).close(d(i));
    n.close(d(4));
    for (let i = 5; i < 11; i++) n.log(d(i), good).close(d(i));
    expect(n.state.streak).toBe(10);
    n.log(d(11), good).close(d(11));
    expect(n.stored.get(d(4))).toMatchObject({ streakOutcome: 'lost', streakAfter: 0 });
    expect(n.state).toMatchObject({ streak: 7, bestStreak: 10, lastStreakLostDate: d(11) });
    // It is final: the next nights do not look at it again, and nothing brings it back.
    n.log(d(4), good).log(d(12), good).close(d(12));
    expect(n.state.streak).toBe(8);
  });

  it('a day logged late that fails is an ordinary miss', () => {
    const n = new Nights();
    n.log(d(0), good).close(d(0));
    n.close(d(1));
    n.log(d(1), bad).log(d(2), good).close(d(2));
    expect(n.stored.get(d(1))).toMatchObject({ streakOutcome: 'protected' });
    expect(n.state).toMatchObject({ streak: 2, shields: 0 });
  });
});

describe('recomputeDays – nothing given is taken back', () => {
  it('a counted day that fails after an edit keeps its streak day and its XP', () => {
    const n = new Nights('hardcore');
    for (let i = 0; i < 3; i++) n.log(d(i), good).close(d(i));
    const { xp } = n.state;
    n.log(d(1), bad).log(d(3), good).close(d(3));
    expect(n.stored.get(d(1))!.record.result).toBe('fail');
    expect(n.stored.get(d(1))).toMatchObject({ streakOutcome: 'held', xp: 100 });
    // Not counted any more, but not broken either – and it stays so on the following nights.
    expect(n.state.streak).toBe(3);
    expect(n.state.xp).toBe(xp + 100);
    n.log(d(4), good).close(d(4));
    expect(n.state.streak).toBe(4);
  });

  it('does not spend a shield twice, nor on a day that was already lost', () => {
    const n = new Nights('standard');
    for (let i = 0; i < 2; i++) n.log(d(i), good).close(d(i));
    n.log(d(2), bad).close(d(2)); // the starter shield is spent
    n.log(d(3), bad).close(d(3)); // nothing left: lost
    expect(n.state).toMatchObject({ streak: 0, shields: 0, lastStreakLostDate: d(3) });
    for (let i = 4; i < 7; i++) n.log(d(i), good).close(d(i)); // ⭐ days earn new shields
    expect(n.state.streak).toBe(3);
    expect(n.state.shields).toBeGreaterThan(0);
    expect(n.stored.get(d(3))!.streakOutcome).toBe('lost');
    expect(n.ledger.filter((l) => l.reason === 'protect_streak')).toHaveLength(1);
  });

  it('a rest period added afterwards holds the days it covers', () => {
    const n = new Nights('hardcore');
    for (let i = 0; i < 3; i++) n.log(d(i), good).close(d(i));
    n.log(d(3), bad).close(d(3));
    n.log(d(4), bad).close(d(4));
    expect(n.state.streak).toBe(0);
    n.rest.add(d(3)).add(d(4));
    n.log(d(5), good).close(d(5));
    expect(n.stored.get(d(3))).toMatchObject({ streakOutcome: 'held', streakAfter: 3 });
    expect(n.state.streak).toBe(4);
  });
});

describe('recomputeDays – rewards', () => {
  it('a completed quest counts once, and stays completed', () => {
    const quest: Quest = { code: 'hit_protein_target', stat: 'protein', xpReward: 15, params: {} };
    const n = new Nights();
    n.log(d(0), good).close(d(0));
    n.close(d(1));
    const day = (score: DayScoreData, completed: boolean): RecomputeDay => ({ stored: n.stored.get(d(1))!, score, quests: [{ quest, completed }] });
    const base = { asOf: d(2), streakBefore: 1 };
    const r = recomputeDays(n.state, { ...base, days: [day(good, false)] });
    expect(r.days[0]!.questResults).toEqual([{ quest, completed: true, xp: 15 }]);
    expect(r.state.xp).toBe(n.state.xp + 100 + 15);
    // Already completed at closing: its XP is part of what was given.
    const kept = recomputeDays(n.state, { ...base, days: [{ ...day(bad, true), stored: { ...n.stored.get(d(1))!, xp: 15 } }] });
    expect(kept.days[0]!.questResults[0]!.completed).toBe(true);
  });

  it('late days can beat the boss of their week and make the week perfect', () => {
    const n = new Nights();
    for (let i = 0; i < 7; i++) {
      if (i !== 2 && i !== 4 && i !== 5) n.log(d(i), good);
      n.close(d(i));
    }
    expect(n.bosses.get(mon)).toMatchObject({ bossCode: 'sugar_demon', hits: 4, wonAt: null });
    expect(n.state.badges).not.toContain('perfect_week');

    for (const i of [2, 4, 5]) n.log(d(i), good);
    n.log(d(7), good).close(d(7)); // Monday of the next week
    expect(n.bosses.get(mon)).toMatchObject({ hits: 5, wonAt: d(4) });
    expect(n.last!.events).toEqual(
      expect.arrayContaining([
        { type: 'boss_defeated', bossCode: 'sugar_demon' },
        { type: 'perfect_week', weekStart: mon },
        { type: 'badge_earned', code: 'perfect_week' },
        { type: 'badge_earned', code: 'streak_7' },
      ]),
    );
    expect(n.state).toMatchObject({ streak: 8, bossWins: 1 });
    // The new week's boss is untouched and won only by its own days.
    expect(n.state.boss).toMatchObject({ weekStart: d(7), hits: 1 });
    expect(sumLedger(n.ledger)).toEqual({ shields: n.state.shields, fragments: n.state.shieldFragments });
  });

  it('returns stat snapshots from the first changed day on', () => {
    const n = new Nights();
    for (let i = 0; i < 4; i++) n.log(d(i), i === 2 ? bad : good).close(d(i));
    n.log(d(2), good);
    const r = n.recompute(d(4));
    expect(r.days.map((x) => x.stats === null)).toEqual([true, true, false, false]);
    expect(r.days[3]!.stats).toMatchObject({ protein: 100, sleep: 100 });
  });
});

describe('recomputeDays – days closed with the old rules', () => {
  const old = (localDate: string, outcome: StoredDay['streakOutcome'], streakAfter: number): StoredDay => ({
    record: { localDate, total: 44, result: 'fail', freeDay: 'none', shieldUsed: false, criteria: criteria(), strengthTrendPct: null, bodyProgressScore: null },
    pillars: { nutrition: 24, sleep: 0, training: 15, water: 0, tasks: 0, weight: 5 },
    strictness: 'standard',
    streakOutcome: outcome,
    streakAfter,
    xp: 44,
    excellentRewarded: false,
  });

  it('scores the whole history again, once, without spending a shield on old days', () => {
    const facts = [good, bad, good, { ...good, sleep: null, water: null }, emptyDay(), good, good, good, good, good, good, good, good];
    const state: CoachState = { ...createInitialCoachState(mon).state, xp: 44 * facts.length, lastClosedDate: d(12), lastStreakLostDate: null };
    const days = facts.map((score, i): RecomputeDay => ({ stored: old(d(i), 'none', 0), score }));
    const r = recomputeDays({ ...state, history: days.map((x) => x.stored.record) }, { asOf: d(12), streakBefore: 0, days });
    expect(r.days.map((x) => x.streakAfter)).toEqual([1, 0, 1, 2, 0, 1, 2, 3, 4, 5, 6, 7, 8]);
    expect(r.days.map((x) => x.record.result).slice(0, 5)).toEqual(['excellent', 'fail', 'excellent', 'pass', 'incomplete']);
    expect(r.days.every((x) => x.changed && x.record.missing !== undefined)).toBe(true);
    expect(r.ledger.filter((l) => l.deltaShields < 0)).toEqual([]);
    expect(r.state.streak).toBe(8);
    expect(r.state.xp).toBeGreaterThan(state.xp);
  });

  it('reads the streak of an old day from its events', () => {
    expect(streakFromEvents([{ type: 'day_scored', total: 80, result: 'pass' }, { type: 'streak_extended', streak: 4 }])).toEqual({ outcome: 'extended', streak: 4 });
    expect(streakFromEvents([{ type: 'shield_used', purpose: 'protect_streak' }, { type: 'streak_protected', streak: 9 }])).toEqual({ outcome: 'protected', streak: 9 });
    expect(streakFromEvents([{ type: 'rest_mode_day' }, { type: 'streak_held', streak: 5 }])).toEqual({ outcome: 'held', streak: 5 });
    expect(streakFromEvents([{ type: 'streak_lost', previousStreak: 3 }])).toEqual({ outcome: 'lost', streak: 0 });
    expect(streakFromEvents([])).toEqual({ outcome: 'none', streak: 0 });
  });
});

describe('withStoredPlan', () => {
  it('keeps what was due at the first closing and reads what was done again', () => {
    const now: DayScoreData = { ...perfectDay(), workout: { scheduledSessions: 0, completedSessions: 1 }, tasks: { scheduled: 5, completed: 4 }, weight: { weighInDue: false, weighed: true } };
    const r = withStoredPlan(now, criteria({ workoutsScheduled: 1, workoutsCompleted: 0, tasksScheduled: 2, tasksCompleted: 1, weighed: false }));
    expect(r.workout).toEqual({ scheduledSessions: 1, completedSessions: 1 });
    expect(r.tasks).toEqual({ scheduled: 2, completed: 2 });
    expect(r.weight).toEqual({ weighInDue: true, weighed: true });
    expect(withStoredPlan(now, criteria({ weighed: null })).weight.weighInDue).toBe(false);
  });

  it('a program without fixed days: a trained day is a scheduled day', () => {
    const now: DayScoreData = { ...perfectDay(), workout: { scheduledSessions: 1, completedSessions: 1 } };
    expect(withStoredPlan(now, criteria(), { rotation: true }).workout).toEqual({ scheduledSessions: 1, completedSessions: 1 });
    expect(withStoredPlan(now, criteria()).workout).toEqual({ scheduledSessions: 0, completedSessions: 1 });
  });
});

describe('openDays', () => {
  it('lists the days without food that can still be logged', () => {
    const days = [
      { localDate: '2026-12-28', result: 'incomplete' },
      { localDate: '2026-12-21', result: 'incomplete' },
      { localDate: '2026-12-20', result: 'incomplete' },
      { localDate: '2026-12-27', result: 'fail' },
    ];
    expect(openDays(days, '2026-12-28')).toEqual([
      { localDate: '2026-12-21', deadline: '2026-12-28' },
      { localDate: '2026-12-28', deadline: '2027-01-04' },
    ]);
  });
});

/** Small deterministic generator for the property tests. */
function rng(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 2 ** 32;
  };
}

describe('late or in time, the result is the same', () => {
  const kinds = [good, good, good, bad, { ...good, sleep: null, water: null }, { ...good, water: { ml: 900, targetMl: 2500 } }];

  it.each(Array.from({ length: 40 }, (_, i) => i + 1))('person %i', (seed) => {
    const r = rng(seed * 7919);
    const len = 25;
    const truth = Array.from({ length: len }, () => kinds[Math.floor(r() * kinds.length)]!);
    // Logged on the day itself, or 1–7 days later.
    const delay = truth.map(() => (r() < 0.6 ? 0 : 1 + Math.floor(r() * BACKFILL_DAYS)));
    const inTime = new Nights('hardcore');
    const late = new Nights('hardcore');
    for (let day = 0; day < len + BACKFILL_DAYS; day++) {
      const facts = truth[day] ?? good;
      inTime.log(d(day), facts).close(d(day));
      for (let i = 0; i <= day; i++) if (i + (delay[i] ?? 0) <= day) late.log(d(i), truth[i] ?? good);
      const before = { xp: late.state.xp, best: late.state.bestStreak, badges: late.state.badges.length };
      late.close(d(day));
      // Never taken back, whatever is found out later.
      expect(late.state.xp).toBeGreaterThanOrEqual(before.xp);
      expect(late.state.bestStreak).toBeGreaterThanOrEqual(before.best);
      expect(late.state.badges.length).toBeGreaterThanOrEqual(before.badges);
      expect(sumLedger(late.ledger)).toEqual({ shields: late.state.shields, fragments: late.state.shieldFragments });
    }
    expect(late.state.streak).toBe(inTime.state.streak);
    expect([...late.stored.values()].map((x) => [x.record.localDate, x.record.total, x.record.result, x.streakAfter])).toEqual(
      [...inTime.stored.values()].map((x) => [x.record.localDate, x.record.total, x.record.result, x.streakAfter]),
    );
    expect(late.state.xp).toBeGreaterThanOrEqual(inTime.state.xp);
    // A second run on the same data changes nothing.
    expect(late.recompute(d(len + BACKFILL_DAYS)).changed).toBe(false);
  });
});
