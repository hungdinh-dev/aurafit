/**
 * Lịch giờ (WRK-34 / WRK-37): what is drawn on each date. Past workouts come from the workouts
 * themselves, at the time they really happened – also those trained before this program or outside
 * it – and planned sessions from the program. A planned session without a start time is placed at
 * the user's usual time and flagged `estimated`. Pure; tested in `__tests__/timeBlocks.test.ts`.
 */
import { time, workout } from '@aurafit/core';

import type { PlanSession } from '../api';
import { splitTag, type SplitTag } from '../split';
import { MIN_BLOCK_MIN, clockToMin } from './timeGrid';

/** done = trained (green) · planned = not trained yet · missed = its day passed. */
export type BlockState = 'done' | 'planned' | 'missed';

/** A completed workout with what the calendar needs to name it. */
export interface PastWorkout {
  id: string;
  localDate: string;
  /** UTC ISO. */
  startedAt: string;
  endedAt: string | null;
  /** Name of the planned session it was started from; null for a free workout. */
  plannedName: string | null;
  /** Distinct exercises with a logged set, in no particular order. */
  exerciseSlugs: readonly string[];
  sets: number;
}

export interface PastCardio {
  id: string;
  localDate: string;
  startedAt: string | null;
  minutes: number;
  activity: string;
}

export interface TimeBlock {
  key: string;
  date: string;
  state: BlockState;
  /** Split of a gym session; null for cardio. */
  tag: SplitTag | null;
  /** Cardio activity code; null for a gym session. */
  activity: string | null;
  startMin: number;
  minutes: number;
  /** The start time is the usual one, not one the user set. */
  estimated: boolean;
  /** Planned session (opens the start-time sheet). */
  sessionId: string | null;
  /** Completed workout (opens its summary). */
  workoutId: string | null;
  exerciseSlugs: readonly string[];
  sets: number;
  /** Column inside the day when blocks overlap: `lane` of `lanes`. */
  lane: number;
  lanes: number;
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

/** Usual start of the user's workouts (`workouts` in any order). */
export function usualStartOf(workouts: readonly PastWorkout[], timeZone: string): number | null {
  const starts = [...workouts]
    .sort((a, b) => (a.startedAt < b.startedAt ? -1 : 1))
    .map((w) => time.localMinutesOfDay(w.startedAt, timeZone));
  return workout.usualStartMinutes(starts);
}

/** Drawn length: short sessions still get `MIN_BLOCK_MIN`. */
const drawnEnd = (b: TimeBlock) => b.startMin + Math.max(b.minutes, MIN_BLOCK_MIN);

/** Side-by-side columns for the blocks of one date that overlap in time. */
function withLanes(blocks: TimeBlock[]): TimeBlock[] {
  const sorted = [...blocks].sort((a, b) => a.startMin - b.startMin || b.minutes - a.minutes);
  const out: TimeBlock[] = [];
  let group: TimeBlock[] = [];
  let groupEnd = -1;
  const flush = () => {
    const laneEnds: number[] = [];
    const placed = group.map((b) => {
      const free = laneEnds.findIndex((end) => end <= b.startMin);
      const lane = free >= 0 ? free : laneEnds.length;
      laneEnds[lane] = drawnEnd(b);
      return { ...b, lane };
    });
    out.push(...placed.map((b) => ({ ...b, lanes: laneEnds.length })));
    group = [];
  };
  for (const b of sorted) {
    if (group.length > 0 && b.startMin >= groupEnd) flush();
    if (group.length === 0) groupEnd = -1;
    group.push(b);
    groupEnd = Math.max(groupEnd, drawnEnd(b));
  }
  if (group.length > 0) flush();
  return out;
}

/** Blocks of the dates shown, plus the planned sessions that have no time to be drawn at. */
export function buildTimeBlocks(input: TimeBlocksInput): { blocks: TimeBlock[]; untimed: Map<string, PlanSession> } {
  const blocks: TimeBlock[] = [];
  const untimed = new Map<string, PlanSession>();
  const at = (iso: string) => time.localMinutesOfDay(iso, input.timeZone);

  for (const date of input.dates) {
    const own: TimeBlock[] = [];
    const base = { date, estimated: false, sessionId: null, workoutId: null, lane: 0, lanes: 1 };
    const past = input.workouts.filter((w) => w.localDate === date);
    for (const w of past) {
      own.push({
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
      own.push({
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
    // One workout a day counts as the planned session (the same rule as Tuần / Tháng).
    const day = input.byDate.get(date);
    const planned = day?.session && day.status !== 'done' && past.length === 0 ? input.sessionById.get(day.session.id) : undefined;
    if (day && planned) {
      const set = clockToMin(planned.startTime);
      const startMin = set ?? input.usualMin;
      if (startMin === null) {
        untimed.set(date, planned);
      } else {
        own.push({
          ...base,
          key: `p-${date}-${planned.id}`,
          state: day.status === 'missed' ? 'missed' : 'planned',
          tag: input.tagBySession.get(planned.id) ?? splitTag(planned, input.split),
          activity: null,
          startMin,
          minutes: workout.estimateSessionMinutes(planned.exercises),
          estimated: set === null,
          sessionId: planned.id,
          exerciseSlugs: planned.exercises.map((e) => e.exerciseSlug),
          sets: planned.exercises.reduce((n, e) => n + e.sets, 0),
        });
      }
    }
    blocks.push(...withLanes(own));
  }
  return { blocks, untimed };
}
