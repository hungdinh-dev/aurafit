// The single integration point between close-day and `@aurafit/core` coach. Pure, like build.ts.
//   coach_state, daily_scores …  ──buildCoachState──▶  CoachState
//   closed days of the window    ──recomputeWindow──▶  public.apply_recompute_days(p)
//   the day to close             ──closeLoadedDay──▶   public.apply_close_day(p)
// Core is the only scoring engine; this file only maps field names and units.
import type { BossBattle, BossCode } from '../../../packages/core/src/coach/boss.ts';
import {
  closeDay, type CoachEvent, type CoachState, createInitialCoachState,
} from '../../../packages/core/src/coach/closeDay.ts';
import type { DailyScoreResult } from '../../../packages/core/src/coach/dailyScore.ts';
import { dayScoreData } from '../../../packages/core/src/coach/dayFacts.ts';
import { generateDailyQuests, type Quest } from '../../../packages/core/src/coach/quests.ts';
import {
  recomputeDays, type RecomputedDay, type StoredDay, withStoredPlan,
} from '../../../packages/core/src/coach/recompute.ts';
import { AURA_TIER_ORDER } from '../../../packages/core/src/coach/stats.ts';
import type { StreakOutcome } from '../../../packages/core/src/coach/streak.ts';
import type {
  AuraTier, DayRecord, HardStats, Mood, ShieldLedgerEntry, Strictness,
} from '../../../packages/core/src/coach/types.ts';
import { addDays, startOfIsoWeek } from '../_shared/time.ts';
import { buildDay } from './build.ts';
import { asObject, storedEvents, toRecord, toStoredDay } from './stored.ts';
import type { CloseDayPayload, DaySummary, LoadedDay, RecomputePayload, SummaryRow, WindowRows } from './types.ts';

export const ENGINE_NAME = 'core';

const AURA_TIERS = new Set<string>(AURA_TIER_ORDER);
const MOODS = new Set<string>(['radiant', 'sleepy', 'thirsty', 'hungry', 'fired_up', 'sad', 'neutral']);

function toBattle(b: WindowRows['boss_battles'][number]): BossBattle {
  const reward = asObject(b.reward);
  return {
    weekStart: b.week_start,
    bossCode: b.boss_code as BossCode,
    hitsRequired: b.hits_required,
    hits: b.hits,
    wonAt: typeof reward.won_on === 'string' ? reward.won_on : b.won_at ? b.week_start : null,
    reward: {
      shieldFragments: typeof reward.shieldFragments === 'number' ? reward.shieldFragments : 1,
      accessoryCode: typeof reward.accessoryCode === 'string' ? reward.accessoryCode : `accessory_${b.boss_code}`,
      badgeCode: typeof reward.badgeCode === 'string' ? reward.badgeCode : `boss_${b.boss_code}`,
    },
  };
}

/**
 * Rebuilds core CoachState from coach_state + boss_battles + user_badges + daily_scores history.
 * Returns the starter ledger too when the user has no coach_state row yet.
 */
export function buildCoachState(rows: WindowRows): { state: CoachState; ledger: ShieldLedgerEntry[] } {
  const history = rows.daily_scores.map(toRecord).sort((a, b) => a.localDate.localeCompare(b.localDate));
  const badges = rows.user_badges.map((b) => b.badge_code);
  const row = rows.coach_state;
  if (!row) {
    const init = createInitialCoachState(rows.to);
    return { state: { ...init.state, history, badges }, ledger: init.ledger };
  }
  const boss = [...rows.boss_battles].sort((a, b) => a.week_start.localeCompare(b.week_start)).at(-1);
  return {
    state: {
      xp: Number(row.xp),
      level: row.level,
      streak: row.streak,
      bestStreak: row.best_streak,
      shields: row.shields,
      shieldFragments: row.shield_fragments,
      auraScore: Number(row.aura_score),
      auraTier: (AURA_TIERS.has(row.aura_tier) ? row.aura_tier : 'gray') as AuraTier,
      mood: (MOODS.has(row.mood) ? row.mood : 'neutral') as Mood,
      lastClosedDate: row.last_closed_date,
      lastStreakLostDate: row.last_streak_lost_date,
      lastMonthlyGift: row.last_monthly_gift,
      bossWins: row.boss_wins,
      boss: boss ? toBattle(boss) : null,
      badges,
      history,
    },
    ledger: [],
  };
}

// ---- core → payload

const toStatePayload = (s: CoachState): RecomputePayload['state'] => ({
  xp: s.xp,
  level: s.level,
  streak: s.streak,
  best_streak: s.bestStreak,
  shields: s.shields,
  shield_fragments: s.shieldFragments,
  aura_score: s.auraScore,
  aura_tier: s.auraTier,
  mood: s.mood,
  last_streak_lost_date: s.lastStreakLostDate,
  boss_wins: s.bossWins,
});

const toLedger = (entries: readonly ShieldLedgerEntry[]): RecomputePayload['ledger'] =>
  entries.map((e) => ({
    delta_shields: e.deltaShields, delta_fragments: e.deltaFragments, reason: e.reason, local_date: e.localDate,
  }));

const toBoss = (b: BossBattle) => ({
  week_start: b.weekStart, hits: b.hits, won_on: b.wonAt, reward: { ...b.reward, won_on: b.wonAt },
});

const toStats = (stats: HardStats): CloseDayPayload['stats'] =>
  (Object.entries(stats) as [string, number | null][])
    .filter((e): e is [string, number] => e[1] !== null)
    .map(([stat, value]) => ({ stat, value: Math.round(value * 100) / 100 }));

/** What a day gave and did to the streak: kept in `breakdown`, the next runs start from it. */
interface DayOutcome {
  record: DayRecord;
  score: DailyScoreResult;
  streakOutcome: StreakOutcome;
  streakAfter: number;
  xp: number;
  excellentRewarded: boolean;
  quests: readonly { quest: Quest; completed: boolean; xp: number }[];
  events: readonly CoachEvent[];
}

function toScore(d: DayOutcome): NonNullable<RecomputePayload['days'][number]['score']> {
  const { score, record } = d;
  return {
    nutrition_pts: score.pillars.nutrition,
    sleep_pts: score.pillars.sleep,
    training_pts: score.pillars.training,
    water_pts: score.pillars.water,
    tasks_pts: score.pillars.tasks,
    weight_pts: score.pillars.weight,
    penalty_pts: score.penaltyPts,
    total: score.total,
    result: score.result,
    shield_used: record.shieldUsed,
    breakdown: {
      engine: ENGINE_NAME,
      record,
      detail: score.detail,
      tasks_redistributed: score.tasksRedistributed,
      free_day: record.freeDay,
      // COA-09: read by duo.ts (duo streak held) and the app (day shown as rest, not as a miss).
      rest_day: record.restMode === true,
      xp_gained: d.xp,
      quests: d.quests.map((q) => ({ code: q.quest.code, completed: q.completed, xp: q.xp })),
      events: d.events,
      streak_outcome: d.streakOutcome,
      streak_after: d.streakAfter,
      coverage_pct: score.coveragePct,
      excellent_rewarded: d.excellentRewarded,
    },
  };
}

// ---- days that are already closed

export interface WindowRecompute {
  /** State the next day is closed from. */
  state: CoachState;
  /** `null` = nothing stored has to change. */
  payload: RecomputePayload | null;
  events: CoachEvent[];
  /** Bosses brought down by days logged late. */
  bossesWon: BossBattle[];
  /** Days whose miss became final now and cost a shield. */
  protectedDays: { localDate: string; streak: number }[];
}

export const nothingRecomputed = (state: CoachState): WindowRecompute =>
  ({ state, payload: null, events: [], bossesWon: [], protectedDays: [] });

/** Events that say how the day went; the others are rewards, which stay whatever happens later. */
const RESULT_EVENTS = new Set<CoachEvent['type']>([
  'day_scored', 'rest_mode_day', 'free_day_penalty', 'streak_extended', 'streak_protected', 'streak_held',
  'streak_pending', 'streak_lost', 'below_floor_two_days', 'xp_gained',
]);
const isResultEvent = (e: CoachEvent) =>
  RESULT_EVENTS.has(e.type) || (e.type === 'shield_used' && e.purpose === 'protect_streak');

function streakEvents(d: RecomputedDay, streakBefore: number): CoachEvent[] {
  switch (d.streakOutcome) {
    case 'extended':
      return [{ type: 'streak_extended', streak: d.streakAfter }];
    case 'protected':
      return [{ type: 'shield_used', purpose: 'protect_streak' }, { type: 'streak_protected', streak: d.streakAfter }];
    case 'held':
      return [{ type: 'streak_held', streak: d.streakAfter }];
    case 'pending':
      return [{ type: 'streak_pending', streak: d.streakAfter }];
    case 'lost':
      return [{ type: 'streak_lost', previousStreak: streakBefore }];
    case 'none':
      return [];
  }
}

/** The day's events after it was scored again: new result, every reward given so far. */
function eventsAfter(d: RecomputedDay, was: StoredDay, before: readonly CoachEvent[], quests: LoadedDay['quests'], streakBefore: number): CoachEvent[] {
  const wasDone = new Set(quests.filter((q) => q.completed).map((q) => q.quest.code));
  return [
    d.record.restMode ? { type: 'rest_mode_day' } : { type: 'day_scored', total: d.score.total, result: d.score.result },
    ...(d.score.penaltyPts > 0 ? [{ type: 'free_day_penalty', penaltyPts: d.score.penaltyPts } as const] : []),
    ...streakEvents(d, streakBefore),
    ...before.filter((e) => !isResultEvent(e)),
    ...(d.excellentRewarded && !was.excellentRewarded ? [{ type: 'excellent_day' } as const] : []),
    ...d.questResults.filter((q) => q.completed && !wasDone.has(q.quest.code))
      .map((q) => ({ type: 'quest_completed', code: q.quest.code, xp: q.xp }) as const),
    { type: 'xp_gained', xp: d.xp },
  ];
}

/** Same content whatever the key order (jsonb does not keep it). */
const eventKey = (e: CoachEvent) => JSON.stringify(Object.entries(e).sort(([a], [b]) => (a < b ? -1 : 1)));

function sameSummary(row: SummaryRow | undefined, next: DaySummary): boolean {
  if (!row) return false;
  return (Object.keys(next) as (keyof DaySummary)[]).every((k) => {
    const a = row[k] ?? null;
    const b = next[k];
    if (a === null || b === null) return a === b;
    // Stored as HH:MM:SS.
    if (k === 'wake_time') return String(a).slice(0, 5) === b;
    return typeof b === 'number' ? Number(a) === b : a === b;
  });
}

/** Streak before the window. Without an older closed day it follows from the first day itself. */
function streakBeforeWindow(rows: WindowRows, first: StoredDay, events: readonly CoachEvent[]): number {
  const older = rows.daily_scores.filter((r) => r.local_date < rows.from)
    .sort((a, b) => a.local_date.localeCompare(b.local_date)).at(-1);
  if (older) return toStoredDay(older).streakAfter;
  if (first.streakOutcome === 'extended') return first.streakAfter - 1;
  const lost = events.find((e) => e.type === 'streak_lost');
  return first.streakOutcome === 'lost' && lost ? lost.previousStreak : first.streakAfter;
}

/** Scores the closed days of the window again from their rows as they are now. */
export function recomputeWindow(rows: WindowRows, prev: CoachState, now: Date): WindowRecompute {
  const closed = rows.daily_scores.filter((r) => r.local_date >= rows.from && r.local_date <= rows.to)
    .sort((a, b) => a.local_date.localeCompare(b.local_date));
  if (!rows.coach_state || closed.length === 0) return nothingRecomputed(prev);

  const stored = closed.map(toStoredDay);
  const days = closed.map((r) => buildDay(rows, r.local_date));
  const weeks = new Set(closed.map((r) => startOfIsoWeek(r.local_date)));
  const streakBefore = streakBeforeWindow(rows, stored[0]!, storedEvents(closed[0]!));
  const result = recomputeDays(prev, {
    asOf: rows.to,
    streakBefore,
    days: days.map((day, i) => ({
      stored: stored[i]!,
      score: withStoredPlan(dayScoreData(day.facts), stored[i]!.record.criteria, { rotation: day.rotation }),
      restMode: day.restMode,
      quests: day.quests,
      questFacts: day.questFacts,
      newPrs: day.newPrs,
      calisthenicsLevelUps: day.calisthenicsLevelUps,
    })),
    bosses: rows.boss_battles.filter((b) => weeks.has(b.week_start)).map(toBattle),
  });

  const payloadDays: RecomputePayload['days'] = [];
  result.days.forEach((d, i) => {
    const before = storedEvents(closed[i]!);
    const summary: DaySummary = { ...days[i]!.summary, is_free_day: d.score.isFreeDay };
    const summaryChanged = !sameSummary(rows.daily_summaries.find((s) => s.local_date === d.localDate), summary);
    // The news of the run (level, badge, boss …) is kept with the last day it scored.
    const known = new Set(before.map(eventKey));
    const news = i === result.days.length - 1 ? result.events.filter((e) => !known.has(eventKey(e))) : [];
    const scoreChanged = d.changed || news.length > 0;
    if (!scoreChanged && !summaryChanged && d.stats === null) return;
    const score = toScore({
      ...d,
      // A rest day closes without quests: only what was done anyway is listed.
      quests: d.record.restMode ? d.questResults.filter((q) => q.completed) : d.questResults,
      events: [
        ...eventsAfter(d, stored[i]!, before, days[i]!.quests, i === 0 ? streakBefore : result.days[i - 1]!.streakAfter),
        ...news,
      ],
    });
    score.breakdown.recomputed_at = now.toISOString();
    payloadDays.push({
      local_date: d.localDate,
      summary: summaryChanged ? summary : null,
      score: scoreChanged ? score : null,
      ...(d.stats ? { stats: toStats(d.stats) } : {}),
      quests_completed: d.questResults.filter((q) => q.completed).map((q) => q.quest.code),
    });
  });
  if (payloadDays.length === 0) return nothingRecomputed(prev);

  return {
    state: result.state,
    payload: {
      user_id: rows.user_id,
      base: {
        last_closed_date: prev.lastClosedDate, xp: prev.xp, streak: prev.streak, shields: prev.shields,
        shield_fragments: prev.shieldFragments,
      },
      state: toStatePayload(result.state),
      days: payloadDays,
      bosses: result.bosses.map(toBoss),
      ledger: toLedger(result.ledger),
      badges: result.newBadges,
    },
    events: result.events,
    bossesWon: result.bosses.filter((b) => b.wonAt !== null),
    protectedDays: result.days
      .filter((d, i) => d.streakOutcome === 'protected' && stored[i]!.streakOutcome !== 'protected')
      .map((d) => ({ localDate: d.localDate, streak: d.streakAfter })),
  };
}

// ---- the day to close

/** Runs core for the due day. Throws `day_already_closed:<date>` like core does. */
export function closeLoadedDay(
  rows: WindowRows, start: { state: CoachState; ledger: ShieldLedgerEntry[] },
): { payload: CloseDayPayload; state: CoachState; events: CoachEvent[] } {
  const day = buildDay(rows, rows.to);
  const r = closeDay(start.state, {
    localDate: day.localDate,
    settings: {
      strictness: (rows.coach_settings?.strictness ?? 'standard') as Strictness,
      freeDaysPerWeek: rows.coach_settings?.free_days_per_week ?? null,
    },
    score: dayScoreData(day.facts),
    freeDayRequest: day.freeDayRequest,
    restMode: day.restMode,
    quests: day.quests.map((q) => q.quest),
    questFacts: day.questFacts,
    weekPlan: { scheduledWorkouts: day.scheduledThisWeek, hasActiveTasks: day.activeTasks > 0 },
    newPrs: day.newPrs,
    calisthenicsLevelUps: day.calisthenicsLevelUps,
  });
  const nextDate = addDays(day.localDate, 1);
  const nextQuests = generateDailyQuests({
    localDate: nextDate,
    stats: r.stats,
    workoutScheduledToday: day.tomorrow.workoutScheduled,
    tasksScheduledToday: day.tomorrow.tasksScheduled,
    weighInDueToday: day.tomorrow.weighInDue,
  });
  const boss = r.state.boss;
  const payload: CloseDayPayload = {
    user_id: rows.user_id,
    local_date: day.localDate,
    summary: { ...day.summary, is_free_day: r.score.isFreeDay },
    score: {
      ...toScore({
        record: r.record,
        score: r.score,
        streakOutcome: r.streakOutcome,
        streakAfter: r.state.streak,
        xp: r.xpGained,
        excellentRewarded: r.score.result === 'excellent' && !r.record.restMode,
        quests: r.questResults,
        events: r.events,
      }),
      strictness: r.score.strictness,
      is_free_day: r.score.isFreeDay,
    },
    state: { ...toStatePayload(r.state), last_monthly_gift: r.state.lastMonthlyGift },
    ledger: toLedger([...start.ledger, ...r.ledger]),
    badges: r.state.badges.filter((b) => !start.state.badges.includes(b)),
    stats: toStats(r.stats),
    quests_completed: r.questResults.filter((q) => q.completed).map((q) => q.quest.code),
    quests_next: nextQuests.map((q) => ({
      local_date: nextDate, code: q.code, stat: q.stat, params: q.params, xp_reward: q.xpReward,
    })),
    boss: boss ? { ...toBoss(boss), boss_code: boss.bossCode, hits_required: boss.hitsRequired } : null,
  };
  return { payload, state: r.state, events: r.events };
}
