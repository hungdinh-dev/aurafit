/**
 * Words of the weekly meeting (HLT-07): dates, the closed page, step 1 and the thin week. Pure: `t` of
 * the `weekly` namespace, tested in both languages. Steps 2 and 3 are in `resultText.ts`, 4 and 5 in
 * `nextText.ts`.
 */
import { coach, time, workout } from '@aurafit/core';
import type { TFunction } from 'i18next';

import type { Formatter } from '@/features/coach/lib/format';

export type WeeklyT = TFunction<'weekly'>;

/**
 * A meeting held from Monday to Wednesday: the week looked back on is "last week" and the one being
 * planned has begun. i18next then takes the `_late` text of a key, where there is one.
 */
export const when = (late: boolean) => ({ context: late ? 'late' : undefined });

export const capital = (s: string): string => s.charAt(0).toUpperCase() + s.slice(1);
export const uncapital = (s: string): string => s.charAt(0).toLowerCase() + s.slice(1);

/** "năm": counts of days and rows, which stay under eight here. */
export function inWords(t: WeeklyT, n: number): string {
  return n >= 1 && n <= 7 ? t(`meeting.number.${n as time.IsoWeekday}`) : String(n);
}

/** "Thứ Năm 31/12" */
export function dayName(t: WeeklyT, f: Pick<Formatter, 'dayMonth'>, date: string): string {
  return t('meeting.date', { weekday: t(`meeting.weekday.${time.isoWeekday(date)}`), date: f.dayMonth(date) });
}

/** When the next meeting opens. `date` is its Sunday. */
export function closedText(t: WeeklyT, f: Pick<Formatter, 'dayMonth' | 'timeOfDay'>, date: string, today: string): { title: string; text: string } {
  const day = dayName(t, f, date);
  const at = { time: f.timeOfDay(coach.MEETING_FROM_MIN) };
  const what = t('meeting.closed.what');
  // Only the first meeting of a plan is later than this Sunday.
  if (date > time.addDays(time.startOfWeek(today), 6)) return { title: t('meeting.closed.first', { ...at, day }), text: what };
  return { title: t(date === today ? 'meeting.closed.today' : 'meeting.closed.thisWeek', at), text: t('meeting.closed.day', { day, what }) };
}

// The week, step 1 -----------------------------------------------------------------------------

/** "Năm ngày đủ, còn hai ngày cần bạn nói giúp." */
export function daysLine(t: WeeklyT, week: { full: number; left: number }): string {
  const words = (n: number) => ({ count: n, number: inWords(t, n) });
  const full = week.full > 0 ? t('meeting.days.full', words(week.full)) : null;
  if (week.left > 0) {
    if (!full) return capital(`${t('meeting.days.onlyLeft', words(week.left))}.`);
    return capital(t('meeting.days.both', { full, left: t('meeting.days.left', words(week.left)) }));
  }
  if (week.full === 7) return t('meeting.days.wholeWeek');
  return full ? capital(t('meeting.days.ready', { full })) : t('meeting.days.answered');
}

export type DotLook = 'full' | 'ask' | 'ring';
type DotState = 'full' | 'ask' | 'skipped' | 'empty' | 'little' | 'today' | 'before';

function dotState(day: coach.WeekDay | null, asks: boolean): DotState {
  if (!day) return 'before';
  if (day.state === 'logged' || day.state === 'confirmed') return 'full';
  if (day.state === 'low') return asks ? 'ask' : 'little';
  if (day.state === 'empty') return asks ? 'ask' : 'empty';
  return day.state === 'future' ? 'empty' : day.state;
}

/** How a day looks and what a screen reader says about it. `asks`: this page has questions about the days. */
export function dayDot(t: WeeklyT, date: string, day: coach.WeekDay | null, asks: boolean): { look: DotLook; label: string } {
  const state = dotState(day, asks);
  return {
    look: state === 'full' || state === 'ask' ? state : 'ring',
    label: t('meeting.days.dot', { day: t(`meeting.weekday.${time.isoWeekday(date)}`), state: t(`meeting.days.state.${state}`) }),
  };
}

/** What is asked about one day. `meals`: how many of the four meals have food. */
export function dayQuestion(
  t: WeeklyT,
  f: Pick<Formatter, 'dayMonth' | 'num'>,
  q: { date: string; kcal: number | null; meals: number; hasUsual: boolean; hideNumbers: boolean },
): { title: string; text: string } {
  const day = dayName(t, f, q.date);
  if (!q.kcal) {
    return { title: t('meeting.days.nothing', { day }), text: t(q.date.endsWith('-01-01') ? 'meeting.days.newYear' : 'meeting.days.fine') };
  }
  const kcal = f.num(q.kcal);
  const title = q.meals === 1 ? 'meeting.days.oneMeal' : q.meals === 2 ? 'meeting.days.twoMeals' : 'meeting.days.little';
  // "Less than usual" is only true when a normal day is there to compare with.
  const text = q.hideNumbers
    ? t(q.hasUsual ? 'meeting.days.belowUsualHidden' : 'meeting.days.looksShortHidden')
    : t(q.hasUsual ? 'meeting.days.belowUsual' : 'meeting.days.looksShort', { kcal });
  return { title: t(title, { day }), text };
}

/** "Cân 4 lần, ngủ 5 đêm: đủ dùng." Few weigh-ins never stop the meeting, they only say less. */
export function bodyLine(t: WeeklyT, week: { weighIns: number; nights: number; late: boolean }): string {
  const need = t('meeting.days.needWeight', { count: coach.WEEK_ENOUGH.weighIns });
  if (week.weighIns === 0) return t('meeting.days.noWeight', { ...when(week.late), need });
  const parts = [t('meeting.days.weighed', { count: week.weighIns })];
  if (week.nights > 0) parts.push(t('meeting.days.slept', { count: week.nights }));
  const what = parts.join(', ');
  return capital(week.weighIns >= coach.WEEK_ENOUGH.weighIns ? t('meeting.days.enough', { what }) : t('meeting.days.few', { what, need }));
}

// Thin week ------------------------------------------------------------------------------------

/** What is missing, with the real numbers. */
export function thinText(
  t: WeeklyT,
  week: { days: readonly coach.WeekDay[]; loggedDays: number; isFirstWeek: boolean; late: boolean },
): string {
  const late = when(week.late);
  // Somebody who logged a little on more days would not recognise "2 days logged".
  const partly = week.days.some((d) => d.state !== 'logged' && d.state !== 'confirmed' && d.state !== 'today' && (d.kcal ?? 0) > 0);
  const have =
    week.loggedDays > 0
      ? t(partly ? 'meeting.thin.haveFull' : 'meeting.thin.have', { count: week.loggedDays })
      : t(partly ? 'meeting.thin.noneFull' : 'meeting.thin.none', late);
  const need = t('meeting.thin.need', { count: coach.WEEK_ENOUGH.loggedDays });
  // On Sunday evening dinner is often not logged yet, and today may be the day that is missing.
  const todayIsEnough = week.loggedDays === coach.WEEK_ENOUGH.loggedDays - 1 && week.days.some((d) => d.state === 'today');
  const then = todayIsEnough ? t('meeting.thin.today') : t(week.isFirstWeek ? 'meeting.thin.small' : 'meeting.thin.smaller', late);
  return [have, need, then].join(' ');
}

/** The one task of a thin week. `sessions`: names of next week's planned sessions, first ones first. */
export function thinTaskText(t: WeeklyT, task: coach.WeeklyTask, sessions: readonly string[]): { title: string; why: string } {
  const count = task.target;
  if (task.code === 'lunch_days') return { title: t('meeting.thin.lunch'), why: t('meeting.thin.lunchWhy') };
  if (task.code === 'checkin_days') return { title: t('meeting.thin.checkin', { count }), why: t('meeting.thin.checkinWhy') };
  // Only a planned session has a short version.
  if (sessions.length === 0) return { title: t('meeting.thin.sessions', { count }), why: t('meeting.thin.sessionsWhy') };
  const [a, b] = sessions;
  return {
    title: t('meeting.thin.shortSessions', { count, min: workout.SHORT_SESSION_MIN }),
    why: count > 1 && b ? t('meeting.thin.names', { a, b }) : a!,
  };
}
