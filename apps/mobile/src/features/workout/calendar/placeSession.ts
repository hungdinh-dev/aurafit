/**
 * Putting a program session on a day (WRK-33, WRK-36, WRK-47): shared by "Đổi buổi hôm nay", "Đổi buổi"
 * of a later day and "Tập bù" of a missed day. Pure – unit tested in `__tests__/placeSession.test.ts`.
 * - The day's own session goes to the next free day of the week, or is skipped this week.
 * - A session missed earlier this week and trained now leaves its missed day ("đã dời sang …"),
 *   in the same batch, so one undo brings everything back.
 * - A date holds one saved change, so a new change can undo an earlier one on the same date.
 *   `settleDrafts` compares the week the user was shown with the one the rows give, and pins the days
 *   that differ. This week only: the fixed schedule stays. These are our own scheduling rules.
 */
import type { workout } from '@aurafit/core';

import type { ActiveProgram } from '../api';
import { programWeek } from '../plan';
import { toCalendarProgram, type OverrideDraft } from './model';

type Day = workout.CalendarDay;
type Session = workout.CalendarSession;

/** The program's sessions and the program week they are picked for. */
export interface ProgramWeek {
  sessions: readonly Session[];
  weekNo: number;
}

/** Session wanted on each date that changes (null = no session). */
export type WantedWeek = ReadonlyMap<string, Session | null>;

export interface PlacedSession {
  drafts: OverrideDraft[];
  want: WantedWeek;
  /** The day's own session, when another one takes its place, and where it goes (null = skipped this week). */
  displaced: { session: Session; to: string | null } | null;
  /** Missed day of this week the session makes up for. */
  makesUpFor: string | null;
}

export const sessionNameKey = (s: Pick<Session, 'name'>) => s.name.trim().toLowerCase();

/** The same workout: the same row, or another week's / day's copy of it. */
export function sameSession(a: Session | null, b: Session | null): boolean {
  if (!a || !b) return a === b;
  return a.id === b.id || (sessionNameKey(a) === sessionNameKey(b) && a.rotationIndex === b.rotationIndex);
}

/** Nothing trained and nothing missed there yet: the session of this day can still change. */
export function isOpenDay(day: Day, today: string): boolean {
  return day.date >= today && day.status !== 'done' && day.status !== 'missed' && !day.doneWorkoutId;
}

export function programWeekFor(program: ActiveProgram | null, date: string): ProgramWeek | null {
  return program
    ? { sessions: toCalendarProgram(program).sessions, weekNo: programWeek(program.startedOn, date, program.totalWeeks) }
    : null;
}

/**
 * One session of each kind of the program that is not in `names`, in program order. The nearest
 * copy: this week's, then a later week's, then an earlier one. A first week that still follows the
 * previous program (no rotation index, WRK-40) is left out: the user's own exercises and loads count.
 */
export function programSessions({ sessions, weekNo }: ProgramWeek, names: ReadonlySet<string> = new Set()): Session[] {
  const own = sessions.filter((s) => s.rotationIndex !== null);
  const rank = (s: Session) => (s.weekNo >= weekNo ? s.weekNo - weekNo : 1000 + weekNo - s.weekNo);
  const byName = new Map<string, Session>();
  for (const s of own.length > 0 ? own : sessions) {
    const key = sessionNameKey(s);
    const best = byName.get(key);
    if (!names.has(key) && (!best || rank(s) < rank(best))) byName.set(key, s);
  }
  return [...byName.values()].sort((a, b) => (a.rotationIndex ?? 0) - (b.rotationIndex ?? 0) || (a.dayOfWeek ?? 0) - (b.dayOfWeek ?? 0));
}

/** Next rest day of the week after `date` with nothing on it (no session, no sport). */
export function nextFreeDay(week: readonly Day[], date: string): string | null {
  return (
    week.find((d) => d.date > date && d.status === 'rest' && !d.session && d.activities.length === 0 && !d.doneWorkoutId)?.date ??
    null
  );
}

/** What already happened to a session this week: missed on a day (can be made up), or trained. */
export function weekHistory(week: readonly Day[], session: Session): { status: 'missed' | 'done'; date: string } | null {
  const on = (status: 'missed' | 'done') => week.find((d) => d.status === status && sameSession(d.session, session));
  const hit = on('missed') ?? on('done');
  return hit ? { status: hit.status as 'missed' | 'done', date: hit.date } : null;
}

/** A row that says by itself what is on `day`; a sport noted on that date is kept. */
function pinRow(day: Day, session: Session | null): OverrideDraft {
  const sport = day.override?.kind === 'sport' ? day.override : null;
  return {
    localDate: day.date,
    kind: sport ? 'sport' : session ? 'swap' : 'skipped',
    action: session ? 'instead' : 'replace',
    toDate: null,
    sport: sport?.sport ?? null,
    minutes: sport?.minutes ?? null,
    intensity: sport?.intensity ?? null,
    replacementSessionId: session?.id ?? null,
  };
}

/** Trains `session` on `date`; the session already there moves to the next free day, or is dropped. */
export function placeSession(input: {
  week: readonly Day[];
  date: string;
  session: Session;
  displaced: 'later' | 'drop';
}): PlacedSession {
  const { week, date, session } = input;
  const day = week.find((d) => d.date === date);
  if (!day) return { drafts: [], want: new Map(), displaced: null, makesUpFor: null };
  const own = day.session && !sameSession(day.session, session) ? day.session : null;
  const to = own && input.displaced === 'later' ? nextFreeDay(week, date) : null;
  const missed = week.find((d) => d.date < date && d.status === 'missed' && sameSession(d.session, session));
  const changes: [Day, Session | null][] = [];
  if (missed) changes.push([missed, null]);
  changes.push([day, session]);
  const freeDay = to ? week.find((d) => d.date === to) : undefined;
  if (own && freeDay) changes.push([freeDay, own]);
  return {
    drafts: changes.map(([d, s]) => pinRow(d, s)),
    want: new Map(changes.map(([d, s]) => [d.date, s] as const)),
    displaced: own ? { session: own, to } : null,
    makesUpFor: missed?.date ?? null,
  };
}

/**
 * Rows that really give the week the user was shown: `drafts` when they do; else one row per changed
 * day, plus the days that an overwritten change would put back (`want` wins, the others stay as they are).
 */
export function settleDrafts(input: {
  week: readonly Day[];
  want: WantedWeek;
  drafts: readonly OverrideDraft[];
  resolve: (drafts: readonly OverrideDraft[]) => readonly Day[];
}): OverrideDraft[] {
  const { week, want } = input;
  const wanted = (d: Day) => (want.has(d.date) ? (want.get(d.date) ?? null) : d.session);
  const wrongDates = (drafts: readonly OverrideDraft[]) => {
    const after = new Map(input.resolve(drafts).map((d) => [d.date, d] as const));
    return week.filter((d) => !sameSession(after.get(d.date)?.session ?? null, wanted(d))).map((d) => d.date);
  };
  if (wrongDates(input.drafts).length === 0) return [...input.drafts];
  const pinned = new Set([...input.drafts.map((d) => d.localDate), ...want.keys()]);
  const rows = () => week.filter((d) => pinned.has(d.date)).map((d) => pinRow(d, wanted(d)));
  for (let i = 0; i < week.length; i++) {
    const wrong = new Set(wrongDates(rows()));
    if (wrong.size === 0) break;
    for (const d of week) {
      // The day itself, and a saved move or swap of another day that still lands on it.
      if (wrong.has(d.date) || (d.override?.toDate && wrong.has(d.override.toDate))) pinned.add(d.date);
    }
  }
  return rows();
}

/** The day's session is a copy put there by a change ('instead'), not one of the program's own slots. */
export const isPlaced = (day: Pick<Day, 'session' | 'override'> | null): boolean => !!day?.session && day.override?.action === 'instead';

/** Days a missed session can be made up on: today and the later days of the week not trained yet. */
export function makeUpDays(week: readonly Day[], missedDate: string, today: string): Day[] {
  const missed = week.find((d) => d.date === missedDate && d.status === 'missed');
  return missed ? week.filter((d) => d.date > missedDate && isOpenDay(d, today)) : [];
}

type Named = Pick<Session, 'id' | 'name' | 'rotationIndex'>;

/** An emptied day whose session was put on a later day in the same change ("Đã dời Upper sang Thứ Bảy 2/1"). */
export function movedTo(
  day: Pick<Day, 'session' | 'override'>,
  overrides: readonly workout.CalendarOverride[],
  sessionById: ReadonlyMap<string, Named>
): { name: string; date: string } | null {
  const own = day.override;
  const was = own?.plannedSessionId ? sessionById.get(own.plannedSessionId) : undefined;
  if (day.session || !own?.batchId || own.action !== 'replace' || !was) return null;
  const row = overrides.find((o) => {
    const s = o.batchId === own.batchId && o.localDate > own.localDate && o.replacementSessionId ? sessionById.get(o.replacementSessionId) : undefined;
    return !!s && (s.id === was.id || (sessionNameKey(s) === sessionNameKey(was) && s.rotationIndex === was.rotationIndex));
  });
  return row ? { name: was.name, date: row.localDate } : null;
}

/** Undo is offered until a session put somewhere by the same change has been trained. */
export function canUndo(
  override: workout.CalendarOverride,
  overrides: readonly workout.CalendarOverride[],
  byDate: ReadonlyMap<string, Day>
): boolean {
  return (
    !override.batchId ||
    !overrides.some((o) => o.batchId === override.batchId && o.action === 'instead' && !!byDate.get(o.localDate)?.doneWorkoutId)
  );
}
