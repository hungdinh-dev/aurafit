/**
 * Shared calendar, the training part (WRK-34 / WRK-37 → NOT-03): what was trained and what is planned on
 * each date. Past workouts come from the workouts themselves, at the time they really happened (also
 * those trained before this program or outside it), and planned sessions from the program. A planned
 * session without a start time is placed at the user's usual time and flagged `estimated`. Pure, tested
 * in `__tests__/blocks.test.ts`; notes are added in `model.ts`.
 */
import { time, workout } from '@aurafit/core';

import type { PlanSession } from '@/features/workout/api';
import type { PastWorkout } from '@/features/workout/calendar/timeBlocks';
import { clockToMin } from '@/features/workout/calendar/timeGrid';
import { splitTag, type SplitTag } from '@/features/workout/split';

import type { TimedBlock } from './grid';

/** done = trained (green) · planned = not trained yet · missed = its day passed. */
export type BlockState = 'done' | 'planned' | 'missed';

export interface PastCardio {
  id: string;
  localDate: string;
  startedAt: string | null;
  minutes: number;
  activity: string;
}

/** A workout, a cardio session or a planned session. */
export interface TimeBlock extends TimedBlock {
  key: string;
  date: string;
  state: BlockState;
  /** Split of a gym session; null for cardio. */
  tag: SplitTag | null;
  /** Cardio activity code; null for a gym session. */
  activity: string | null;
  /** The start time is the usual one, not one the user set. */
  estimated: boolean;
  /** Planned session (opens the day's details). */
  sessionId: string | null;
  /** Completed workout (opens its summary). */
  workoutId: string | null;
  exerciseSlugs: readonly string[];
  sets: number;
}

/** A planned session without a time to draw it at. */
export interface UntimedSession {
  tag: SplitTag;
  state: Exclude<BlockState, 'done'>;
}

export interface TimeBlocksInput {
  dates: readonly string[];
  byDate: ReadonlyMap<string, workout.CalendarDay>;
  sessionById: ReadonlyMap<string, PlanSession>;
  tagBySession: ReadonlyMap<string, SplitTag>;
  split: workout.ProgramSplit | null;
  workouts: readonly PastWorkout[];
  cardio: readonly PastCardio[];
  /** Usual start (minutes after midnight), null when unknown. */
  usualMin: number | null;
  timeZone: string;
}

export interface TimeBlocks {
  blocks: TimeBlock[];
  /** By date. */
  untimed: Map<string, UntimedSession>;
}

/** Split of a past workout: from its planned name, else from the muscles trained. */
export function pastTag(w: Pick<PastWorkout, 'plannedName' | 'exerciseSlugs'>, split: workout.ProgramSplit | null): SplitTag {
  const exercises = w.exerciseSlugs.map((exerciseSlug) => ({ exerciseSlug }) as workout.PlannedExercise);
  // Without a program, Push / Pull / Legs says the most about what was trained.
  return splitTag({ name: w.plannedName ?? '', exercises }, split ?? 'ppl');
}

function minutesBetween(from: string, to: string | null): number {
  if (!to) return 0;
  const ms = new Date(to).getTime() - new Date(from).getTime();
  return Number.isFinite(ms) ? Math.max(0, Math.round(ms / 60_000)) : 0;
}

/** Training of the dates shown, plus the planned sessions that have no time to be drawn at. */
export function buildTimeBlocks(input: TimeBlocksInput): TimeBlocks {
  const blocks: TimeBlock[] = [];
  const untimed: TimeBlocks['untimed'] = new Map();
  const at = (iso: string) => time.localMinutesOfDay(iso, input.timeZone);

  for (const date of input.dates) {
    const base = { date, estimated: false, sessionId: null, workoutId: null };
    const past = input.workouts.filter((w) => w.localDate === date);
    for (const w of past) {
      blocks.push({
        ...base,
        key: `w-${w.id}`,
        state: 'done',
        tag: pastTag(w, input.split),
        activity: null,
        startMin: at(w.startedAt),
        minutes: minutesBetween(w.startedAt, w.endedAt),
        workoutId: w.id,
        exerciseSlugs: w.exerciseSlugs,
        sets: w.sets,
      });
    }
    for (const c of input.cardio) {
      if (c.localDate !== date || !c.startedAt) continue;
      blocks.push({
        ...base,
        key: `c-${c.id}`,
        state: 'done',
        tag: null,
        activity: c.activity,
        startMin: at(c.startedAt),
        minutes: c.minutes,
        exerciseSlugs: [],
        sets: 0,
      });
    }
    // One workout a day counts as the planned session (the same rule as Tuần / Tháng on Lịch tập).
    const day = input.byDate.get(date);
    const planned = day?.session && day.status !== 'done' && past.length === 0 ? input.sessionById.get(day.session.id) : undefined;
    if (!day || !planned) continue;
    const tag = input.tagBySession.get(planned.id) ?? splitTag(planned, input.split);
    const state = day.status === 'missed' ? 'missed' : 'planned';
    const set = clockToMin(planned.startTime);
    const startMin = set ?? input.usualMin;
    if (startMin === null) {
      untimed.set(date, { tag, state });
      continue;
    }
    blocks.push({
      ...base,
      key: `p-${date}-${planned.id}`,
      state,
      tag,
      activity: null,
      startMin,
      minutes: workout.estimateSessionMinutes(planned.exercises),
      estimated: set === null,
      sessionId: planned.id,
      exerciseSlugs: planned.exercises.map((e) => e.exerciseSlug),
      sets: planned.exercises.reduce((n, e) => n + e.sets, 0),
    });
  }
  return { blocks, untimed };
}

/** What the program trains, once each, in the order of the week: "Push, Pull, Legs, Upper". */
export function programTags(sessions: readonly PlanSession[], tagBySession: ReadonlyMap<string, SplitTag>): SplitTag[] {
  const order = (s: PlanSession) => s.dayOfWeek ?? s.rotationIndex ?? 0;
  const sorted = [...sessions].sort((a, b) => a.weekNo - b.weekNo || order(a) - order(b));
  return [...new Set(sorted.flatMap((s) => tagBySession.get(s.id) ?? []))];
}
