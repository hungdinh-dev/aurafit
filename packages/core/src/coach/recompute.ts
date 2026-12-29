/**
 * OPS-01 / COA-01 / COA-02 – what is logged late still counts. Every night, before a day is closed,
 * the days that can still be logged (`BACKFILL_DAYS`) are scored again from the raw data. Pure, like
 * `closeDay`; the `close-day` Edge Function stores the result, then closes the day.
 *
 * Our own rules:
 * - The score, the result and the criteria of a day follow the data, up or down.
 * - Nothing already given is taken back: XP is a high-water mark per day; shields, fragments,
 *   quests, badges, levels and beaten bosses stay.
 * - The streak is replayed over the window. A day that now passes restores it (and gives back the
 *   shield it cost). A day without food waits, and counts as missed once it can no longer be logged.
 *   A day that had counted never breaks the streak afterwards, whatever is edited.
 * - A shield is spent only when a miss becomes final now, never for an older day.
 */
import { evaluateBadges } from './badges';
import { replayBoss, type BossBattle, type BossCode } from './boss';
import { isPerfectWeek, questFactsOf, type CoachEvent, type CoachState } from './closeDay';
import { computeDailyScore, isPassing, type DailyScoreResult, type DayScoreData, type PillarPoints } from './dailyScore';
import { addDays, diffDays, weekStart } from './localDate';
import { deriveMood } from './mood';
import { isQuestCompleted, type Quest, type QuestFacts } from './quests';
import { isExpired } from './records';
import { BACKFILL_DAYS, rulesFor } from './rules';
import { addFragments, consumeShield, grantShields, type ShieldWallet } from './shields';
import { auraScore, auraTierFor, compareTiers, computeHardStats } from './stats';
import { applyDayToStreak, type StreakOutcome } from './streak';
import type { DayRecord, HardStats, ScoreCriteria, ShieldLedgerEntry, Strictness } from './types';
import { dailyXp, levelForXp } from './xp';

/** What the last run stored for a closed day. */
export interface StoredDay {
  record: DayRecord;
  pillars: PillarPoints;
  strictness: Strictness;
  /** Days closed before 2026-12-30 do not store these two: read them with `streakFromEvents`. */
  streakOutcome: StreakOutcome;
  streakAfter: number;
  /** XP given for the day so far. */
  xp: number;
  /** The fragment of the ⭐ day was given. */
  excellentRewarded: boolean;
}

export interface RecomputeDay {
  stored: StoredDay;
  /** The day's data as it is now, with the plan of the first closing (`withStoredPlan`). */
  score: DayScoreData;
  /** COA-09: the day lies inside a rest period (one can be added afterwards). */
  restMode?: boolean;
  quests?: readonly { quest: Quest; completed: boolean }[];
  questFacts?: QuestFacts;
  strengthTrendPct?: number | null;
  bodyProgressScore?: number | null;
  newPrs?: number;
  calisthenicsLevelUps?: number;
}

export interface RecomputeInput {
  /** The day that is about to be closed (or the last closed day when nothing is due). */
  asOf: string;
  /** Streak after the last closed day before `days` (0 when there is none). */
  streakBefore: number;
  /** Closed days to score again, oldest first. */
  days: readonly RecomputeDay[];
  /** Bosses of the weeks `days` are in. */
  bosses?: readonly BossBattle[];
}

export interface RecomputedDay {
  localDate: string;
  /** Something stored for the day has to be written again. */
  changed: boolean;
  record: DayRecord;
  score: DailyScoreResult;
  streakOutcome: StreakOutcome;
  streakAfter: number;
  xp: number;
  excellentRewarded: boolean;
  questResults: { quest: Quest; completed: boolean; xp: number }[];
  /** Hard stats as of that day; `null` when no day up to it changed. */
  stats: HardStats | null;
}

export interface RecomputeResult {
  /** State to close the next day from. */
  state: CoachState;
  days: RecomputedDay[];
  /** Bosses whose hits went up. */
  bosses: BossBattle[];
  ledger: ShieldLedgerEntry[];
  newBadges: string[];
  /** Good news of this run (levels, badges, boss, perfect week, streak back). */
  events: CoachEvent[];
  changed: boolean;
}

/**
 * What was due on a day (sessions, tasks, a weigh-in) stays as its first closing saw it: a program or
 * task list changed later must not rewrite the past. What was done is always read again.
 * `rotation`: the program has no fixed days, so every trained day is a scheduled one.
 */
export function withStoredPlan(score: DayScoreData, stored: ScoreCriteria, opts: { rotation?: boolean } = {}): DayScoreData {
  const done = score.workout.completedSessions;
  return {
    ...score,
    workout: {
      scheduledSessions: opts.rotation ? Math.max(stored.workoutsScheduled, done) : stored.workoutsScheduled,
      completedSessions: done,
    },
    tasks: { scheduled: stored.tasksScheduled, completed: Math.min(stored.tasksScheduled, score.tasks.completed) },
    weight: { weighInDue: stored.weighed !== null, weighed: score.weight.weighed },
  };
}

/** Streak outcome of a day closed before the outcome was stored, read from its events. */
export function streakFromEvents(events: readonly CoachEvent[]): { outcome: StreakOutcome; streak: number } {
  for (const e of events) {
    if (e.type === 'streak_extended') return { outcome: 'extended', streak: e.streak };
    if (e.type === 'streak_protected') return { outcome: 'protected', streak: e.streak };
    if (e.type === 'streak_held') return { outcome: 'held', streak: e.streak };
    if (e.type === 'streak_pending') return { outcome: 'pending', streak: e.streak };
    if (e.type === 'streak_lost') return { outcome: 'lost', streak: 0 };
  }
  return { outcome: 'none', streak: 0 };
}

/** Last day on which `localDate` can still be logged late (inclusive). */
export function lateLogDeadline(localDate: string): string {
  return addDays(localDate, BACKFILL_DAYS);
}

type Verdict = 'up' | 'rest' | 'open' | 'miss';

function verdictOf(result: DailyScoreResult['result'], rest: boolean, expired: boolean): Verdict {
  if (rest) return 'rest';
  if (isPassing(result)) return 'up';
  return result === 'incomplete' && !expired ? 'open' : 'miss';
}

/** Same content whatever the key order (jsonb does not keep it); absent = `undefined` = `null`. */
function same(a: unknown, b: unknown): boolean {
  if ((a ?? null) === (b ?? null)) return true;
  if (typeof a !== 'object' || typeof b !== 'object' || a === null || b === null) return false;
  if (Array.isArray(a) !== Array.isArray(b)) return false;
  const x = a as Record<string, unknown>;
  const y = b as Record<string, unknown>;
  return [...new Set([...Object.keys(x), ...Object.keys(y)])].every((k) => same(x[k], y[k]));
}

export function recomputeDays(prev: CoachState, input: RecomputeInput): RecomputeResult {
  const { asOf } = input;
  const days = [...input.days].sort((a, b) => a.stored.record.localDate.localeCompare(b.stored.record.localDate));
  const events: CoachEvent[] = [];
  const ledger: ShieldLedgerEntry[] = [];
  let wallet: ShieldWallet = { shields: prev.shields, fragments: prev.shieldFragments };
  const reward = (reason: 'excellent_day' | 'boss_reward', date: string): void => {
    const f = addFragments(wallet, 1, reason, date);
    wallet = f.wallet;
    ledger.push(...f.ledger);
  };

  let streak = input.streakBefore;
  let bestStreak = prev.bestStreak;
  let lastStreakLostDate = prev.lastStreakLostDate;
  let restoredOn: string | null = null;
  let xp = prev.xp;
  let newPrs = 0;
  let calisthenicsLevelUps = 0;

  const history = new Map(prev.history.map((r) => [r.localDate, r] as const));
  const out: RecomputedDay[] = [];

  for (const day of days) {
    const { stored } = day;
    const date = stored.record.localDate;
    const rest = day.restMode === true;
    const score = computeDailyScore({ ...day.score, strictness: stored.strictness, freeDay: stored.record.freeDay });

    // Streak.
    const verdict = verdictOf(score.result, rest, isExpired(date, asOf));
    const was = stored.streakOutcome;
    let shieldUsed = stored.record.shieldUsed;
    let outcome: StreakOutcome;
    if (verdict === 'up' || verdict === 'rest') {
      outcome = verdict === 'up' ? 'extended' : 'held';
      if (verdict === 'up') streak += 1;
      if (shieldUsed) {
        shieldUsed = false;
        const g = grantShields(wallet, 1, 'refund', date);
        wallet = g.wallet;
        ledger.push(...g.ledger);
        if (g.shieldsGained > 0) events.push({ type: 'shield_refunded', localDate: date });
      }
    } else if (verdict === 'open') {
      outcome = was === 'extended' || was === 'held' ? 'held' : 'pending';
    } else if (shieldUsed) {
      outcome = 'protected';
    } else if (was === 'extended' || was === 'held') {
      outcome = 'held';
    } else if (was === 'lost') {
      outcome = 'lost';
      streak = 0;
    } else {
      // The miss becomes final now: the usual rule, with a shield if there is one.
      const recent = diffDays(date, asOf) <= BACKFILL_DAYS;
      const st = applyDayToStreak({ streak, bestStreak }, 'fail', {
        available: recent ? wallet.shields : 0,
        autoShield: rulesFor(stored.strictness).autoShield,
      });
      outcome = st.outcome;
      streak = st.streak;
      const c = st.shieldUsed ? consumeShield(wallet, 'protect_streak', date) : null;
      if (c) {
        shieldUsed = true;
        wallet = c.wallet;
        ledger.push(c.entry);
      }
      if (outcome === 'lost' && recent) lastStreakLostDate = asOf;
    }
    if (was === 'lost' && outcome !== 'lost') {
      restoredOn = date;
      if (lastStreakLostDate === date) lastStreakLostDate = null;
    }
    bestStreak = Math.max(bestStreak, streak);

    // ⭐ fragment, once per day.
    let { excellentRewarded } = stored;
    if (score.result === 'excellent' && !rest && !excellentRewarded) {
      excellentRewarded = true;
      reward('excellent_day', date);
    }

    // Quests: a completed one stays completed.
    const facts = questFactsOf(score.criteria, day.score.sleep?.bedtimeMin ?? null, day.questFacts);
    const questResults = (day.quests ?? []).map(({ quest, completed }) => {
      const done = completed || (!rest && isQuestCompleted(quest, facts));
      return { quest, completed: done, xp: done ? quest.xpReward : 0 };
    });
    const newQuest = questResults.some((q, i) => q.completed && !day.quests![i]!.completed);

    // XP: only the difference, never less than what was given.
    const dayXp = Math.max(stored.xp, rest ? 0 : dailyXp(score.total, streak, questResults.reduce((s, q) => s + q.xp, 0)));
    xp += dayXp - stored.xp;

    if (!rest) {
      newPrs += day.newPrs ?? 0;
      calisthenicsLevelUps += day.calisthenicsLevelUps ?? 0;
    }

    const record: DayRecord = {
      localDate: date,
      total: score.total,
      result: score.result,
      freeDay: stored.record.freeDay,
      shieldUsed,
      criteria: score.criteria,
      missing: score.missing,
      strengthTrendPct: day.strengthTrendPct ?? stored.record.strengthTrendPct ?? null,
      bodyProgressScore: day.bodyProgressScore ?? stored.record.bodyProgressScore ?? null,
      ...(rest ? { restMode: true } : {}),
    };
    history.set(date, record);
    const changed =
      !same(record, stored.record) ||
      // Days closed before 2026-12-30 have no `missing`: write it even when nothing was missing.
      stored.record.missing === undefined ||
      !same(score.pillars, stored.pillars) ||
      outcome !== was ||
      streak !== stored.streakAfter ||
      dayXp !== stored.xp ||
      excellentRewarded !== stored.excellentRewarded ||
      newQuest;
    out.push({
      localDate: date,
      changed,
      record,
      score,
      streakOutcome: outcome,
      streakAfter: streak,
      xp: dayXp,
      excellentRewarded,
      questResults,
      stats: null,
    });
  }

  const firstChanged = out.findIndex((d) => d.changed);
  if (firstChanged < 0) return { state: prev, days: out, bosses: [], ledger: [], newBadges: [], events: [], changed: false };

  const all = [...history.values()].sort((a, b) => a.localDate.localeCompare(b.localDate));
  const upTo = (date: string): DayRecord[] => all.filter((r) => r.localDate <= date);

  // Stat snapshots of every day from the first changed one.
  out.forEach((d, i) => {
    if (i >= firstChanged) d.stats = computeHardStats(upTo(d.localDate), d.localDate, days[i]!.stored.strictness);
  });

  if (restoredOn !== null && streak > prev.streak) events.push({ type: 'streak_restored', streak, localDate: restoredOn });

  // Bosses of these weeks.
  const bosses: BossBattle[] = [];
  const beaten: BossCode[] = [];
  let bossWins = prev.bossWins;
  let boss = prev.boss;
  for (const b of input.bosses ?? []) {
    const r = replayBoss(b, all);
    if (r.battle === b) continue;
    bosses.push(r.battle);
    if (boss?.weekStart === b.weekStart) boss = r.battle;
    if (!r.defeated) continue;
    bossWins += 1;
    beaten.push(b.bossCode);
    events.push({ type: 'boss_defeated', bossCode: b.bossCode });
    for (let i = 0; i < b.reward.shieldFragments; i++) reward('boss_reward', r.battle.wonAt ?? asOf);
  }

  // Weeks that became perfect.
  const changedWeeks = new Set(out.filter((d) => d.changed).map((d) => weekStart(d.localDate)));
  let perfectWeek = false;
  for (const start of changedWeeks) {
    const end = addDays(start, 6);
    if (!isPerfectWeek(all.filter((r) => r.localDate >= start && r.localDate <= end))) continue;
    perfectWeek = true;
    events.push({ type: 'perfect_week', weekStart: start });
  }

  const level = Math.max(prev.level, levelForXp(xp));
  for (let l = prev.level + 1; l <= level; l++) events.push({ type: 'level_up', level: l });

  // Aura and mood as of the last closed day.
  const last = all[all.length - 1]!;
  const strictness = days[days.length - 1]!.stored.strictness;
  const aura = last.restMode ? prev.auraScore : auraScore(computeHardStats(all, last.localDate, strictness));
  const auraTier = last.restMode ? prev.auraTier : auraTierFor(aura);
  const tierStep = compareTiers(auraTier, prev.auraTier);
  if (tierStep > 0) events.push({ type: 'aura_tier_up', tier: auraTier, previousTier: prev.auraTier });
  if (tierStep < 0) events.push({ type: 'aura_tier_down', tier: auraTier, previousTier: prev.auraTier });

  const newBadges: string[] = [];
  for (const bossDefeated of [null, ...beaten]) {
    newBadges.push(
      ...evaluateBadges(
        {
          streak: Math.max(streak, ...out.map((d) => d.streakAfter)),
          level,
          auraTier,
          excellentToday: out.some((d) => d.excellentRewarded),
          perfectWeek,
          bossDefeated,
          bossWins,
          newPrs,
          calisthenicsLevelUps,
          weightMilestone: false,
          shields: wallet.shields,
        },
        [...prev.badges, ...newBadges],
      ),
    );
  }
  for (const code of newBadges) events.push({ type: 'badge_earned', code });

  return {
    state: {
      ...prev,
      xp,
      level,
      streak,
      bestStreak,
      shields: wallet.shields,
      shieldFragments: wallet.fragments,
      auraScore: aura,
      auraTier,
      mood: deriveMood({ today: addDays(last.localDate, 1), localTimeMin: 3 * 60, streak, streakLostOn: lastStreakLostDate }),
      lastStreakLostDate,
      bossWins,
      boss,
      badges: [...prev.badges, ...newBadges],
      history: all,
    },
    days: out,
    bosses,
    ledger,
    newBadges,
    events,
    changed: true,
  };
}

/** Closed days without food that can still be logged on `today`, oldest first (the streak waits for them). */
export function openDays(
  days: readonly { localDate: string; result: string }[],
  today: string,
): { localDate: string; deadline: string }[] {
  return days
    .filter((d) => d.result === 'incomplete' && lateLogDeadline(d.localDate) >= today)
    .map((d) => ({ localDate: d.localDate, deadline: lateLogDeadline(d.localDate) }))
    .sort((a, b) => a.localDate.localeCompare(b.localDate));
}
