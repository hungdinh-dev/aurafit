/**
 * The words of the reply (board CI1c). Which reply comes first is core's (`health.checkinReply`); this
 * file only adds what is true for this user today: the session, the trend, how many mornings are left.
 * Titles and lines are keys of `checkin:reply`. Pure – tested in `__tests__/reply.test.ts`.
 */
import { health, time } from '@aurafit/core';

import { weightView } from '@/features/health/weightTrendView';

import { previousWeighIn } from './defaults';

/** From this start time a session is "tonight" (our own rule). */
const EVENING_MIN = 18 * 60;
export const NOON_MIN = 12 * 60;
/** The trend moves by grams every day; less than this in a week is not "going down" (our own rule). */
const FALLING_KG_PER_WEEK = 0.1;

export type ReplyTitle = health.CheckinReplyCode | 'first_again' | 'good_sleep_falling';

export type ReplyLineKey =
  | 'short_tonight'
  | 'short_today'
  | 'light_session'
  | 'slow_day'
  | 'no_new_loads'
  | 'sleep_earlier'
  | 'jump_night'
  | 'jump_days'
  | 'jump_falling'
  | 'jump_look'
  | 'has_short'
  | 'easy_session'
  | 'easy_day'
  | 'more_mornings'
  | 'more_mornings_again'
  | 'session_tonight'
  | 'session_today'
  | 'protein_lunch'
  | 'protein_next'
  | 'log_meals'
  | 'as_usual'
  | 'resting'
  | 'offer_short'
  | 'eats_more';

/** One sentence; the values fill its placeholders. */
export interface ReplyLine {
  key: ReplyLineKey;
  session?: string;
  kg?: number;
  count?: number;
}

export interface ReplyInput {
  today: string;
  nowMin: number;
  /** What the server has for today. */
  weightKg: number | null;
  sleepMin: number | null;
  feeling: number | null;
  /** Every weigh-in; today's reading comes from `weightKg`. */
  weighIns: readonly health.WeighIn[];
  /** Day of the survey: the weight typed there is no morning on the scale. */
  surveyDay: string | null;
  /** The goal is a lower weight than today's. */
  losing: boolean;
  /** Planned today and not done yet. `short`: it has a shorter version. */
  session: { name: string; startMin: number | null; short: boolean } | null;
  /** Rest mode: nothing is asked of the user. */
  resting: boolean;
  /** Agreed in a weekly meeting: after short nights this user eats more. */
  eatsMoreAfterShortNights: boolean;
  hideNumbers: boolean;
}

export interface ReplyView {
  reply: health.CheckinReply;
  title: ReplyTitle;
  body: ReplyLine[];
  /** Offer "Đổi bản 20 phút". */
  offerShort: boolean;
}

export function buildReply(input: ReplyInput): ReplyView {
  const { today } = input;
  const session = input.resting ? null : input.session;
  const weightKg = input.hideNumbers ? null : input.weightKg;
  const previous = previousWeighIn(input.weighIns, today, input.surveyDay);
  const weighIns = input.weighIns.filter((w) => w.date < today);
  if (weightKg !== null) weighIns.push({ date: today, weightKg });
  const recentDays = weighIns.map((w) => w.date).filter((day) => time.diffDays(day, today) < health.RECENT_WEIGH_IN_DAYS);

  const reply = health.checkinReply({
    sleepMin: input.sleepMin,
    feeling: input.feeling,
    weightKg,
    previous,
    date: today,
    recentWeighIns: new Set(recentDays).size,
    sessionToday: session !== null,
  });
  const falling = weightKg !== null && input.losing && isFalling(weighIns, today);
  const offerShort = reply.offerShort && session?.short === true;
  const body = linesOf(reply, { ...input, session, falling, offerShort, previous: previous !== null });
  if (offerShort && !body.some((line) => MENTIONS_SHORT.has(line.key))) body.push({ key: 'offer_short' });
  if (reply.sleepGrade === 'short' && input.eatsMoreAfterShortNights && !input.hideNumbers) body.push({ key: 'eats_more' });
  return { reply, title: titleOf(reply, previous !== null, falling), body, offerShort };
}

const MENTIONS_SHORT: ReadonlySet<ReplyLineKey> = new Set(['short_tonight', 'short_today', 'has_short']);

function titleOf({ code, weightDeltaKg }: health.CheckinReply, weighedBefore: boolean, falling: boolean): ReplyTitle {
  if (code === 'first' && weighedBefore) return 'first_again';
  // "Tăng 0,2" stands right under the title: then it does not speak of a falling weight.
  if (code === 'good_sleep' && falling && (weightDeltaKg ?? 0) <= 0) return 'good_sleep_falling';
  return code;
}

type Known = Pick<ReplyInput, 'nowMin' | 'session' | 'resting' | 'hideNumbers'> & { falling: boolean; offerShort: boolean; previous: boolean };

function linesOf(reply: health.CheckinReply, { nowMin, session, resting, hideNumbers, falling, offerShort, previous }: Known): ReplyLine[] {
  const tonight = session !== null && (session.startMin === null ? nowMin >= NOON_MIN : session.startMin >= EVENING_MIN);
  switch (reply.code) {
    case 'short_and_tired':
      if (offerShort) return [{ key: tonight ? 'short_tonight' : 'short_today' }];
      return [session ? { key: 'light_session', session: session.name } : { key: 'slow_day' }];
    case 'short_sleep':
      return [session ? { key: 'no_new_loads', session: session.name } : { key: 'sleep_earlier' }];
    case 'weight_jump': {
      const kg = reply.weightDeltaKg ?? undefined;
      const count = reply.weightDaysAgo ?? 1;
      return [count === 1 ? { key: 'jump_night', kg } : { key: 'jump_days', kg, count }, { key: falling ? 'jump_falling' : 'jump_look' }];
    }
    case 'tired':
      return [session ? { key: offerShort ? 'has_short' : 'easy_session', session: session.name } : { key: 'easy_day' }];
    case 'first':
      return [{ key: previous ? 'more_mornings_again' : 'more_mornings', count: Math.max(1, reply.weighInsMissing) }];
    case 'good_sleep':
    case 'steady': {
      if (resting) return [{ key: 'resting' }];
      const training: ReplyLine[] = session ? [{ key: tonight ? 'session_tonight' : 'session_today', session: session.name }] : [];
      // Whoever hides the numbers is not told what to eat.
      if (hideNumbers) return session ? training : [{ key: 'as_usual' }];
      return [...training, { key: !session ? 'log_meals' : nowMin < NOON_MIN ? 'protein_lunch' : 'protein_next' }];
    }
  }
}

/** Is the goal a lower weight than today's? */
export function isLosing(goal: { goal_type: string; target_weight_kg: number | null } | null, weightKg: number | null): boolean {
  if (!goal) return false;
  if (goal.target_weight_kg === null || weightKg === null) return goal.goal_type === 'lose_fat';
  return Number(goal.target_weight_kg) < weightKg;
}

/** Is the trend, not the scale, lower than a week ago? */
function isFalling(weighIns: readonly health.WeighIn[], today: string): boolean {
  const { hasTrend, stale, change7 } = weightView(weighIns, today);
  return hasTrend && !stale && change7 !== null && change7.kg <= -FALLING_KG_PER_WEEK;
}
