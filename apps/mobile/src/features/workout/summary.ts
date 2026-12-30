/**
 * Workout summary (screen 65 · WRK-04 / WRK-07): pure maths over one session's sets.
 * Best sets, PRs (≤ 10-rep 1RM rule), effective sets per muscle / head come from `@aurafit/core`;
 * this file only groups and shapes the numbers for the summary screen. No React, no I/O.
 */
import { workout } from '@aurafit/core';

import { moveSetTimes, type SessionWindow } from './pastLog';
import { bestOfLogs, toSetLogs } from './sessionLogic';
import { NOTE_MAX_LENGTH, type ActiveSession, type FinishedSession } from './store';

export interface SummaryExerciseInput {
  slug: string;
  /** Sets in the session draft (done or not); null when unknown (session read from the server). */
  plannedSets: number | null;
  /** Done sets. */
  sets: readonly workout.SetLog[];
}

export interface SummaryInput {
  startedAt: string;
  endedAt: string;
  exercises: readonly SummaryExerciseInput[];
}

/** Bests per exercise slug before the session (`personal_records` / earlier sets). */
export type BestsBySlug = Readonly<Record<string, workout.PersonalBests>>;

/** PR shown first when one exercise beats several records. */
export const RECORD_PRIORITY: readonly workout.PersonalRecordKind[] = ['est_1rm', 'max_load', 'max_reps', 'max_time'];

export interface ExerciseSummary {
  slug: string;
  setsDone: number;
  /** Null when the plan is unknown (server-only session). */
  setsPlanned: number | null;
  reps: number;
  volumeKg: number;
  /** Best set: highest est. 1RM, else largest load × reps. */
  best: { loadKg: number | null; addedLoadKg: number | null; reps: number; oneRmKg: number | null } | null;
  /** New records versus `BestsBySlug`, most important first (`RECORD_PRIORITY`). */
  records: workout.PersonalRecordHit[];
}

export interface MuscleSummary {
  muscle: workout.MuscleCode;
  /** Effective sets: primary muscle 1, secondary ½ (core `weeklyVolume`). */
  sets: number;
  /** Only hit as a secondary muscle in this session. */
  secondaryOnly: boolean;
}

export interface SessionTotals {
  /** Null when the session has no end time. */
  durationSec: number | null;
  setsDone: number;
  reps: number;
  volumeKg: number;
}

export interface WorkoutSummary extends SessionTotals {
  setsPlanned: number | null;
  exercises: ExerciseSummary[];
  /** Exercises with at least one new record, in session order. */
  prExercises: ExerciseSummary[];
  /** Planned sets left undone, per exercise. */
  skipped: { slug: string; sets: number }[];
  skippedSets: number;
  /** Muscles trained, most sets first. */
  muscles: MuscleSummary[];
  /** Effective sets per head (heads with sets only). */
  heads: Partial<Record<workout.MuscleHeadCode, number>>;
}

const round2 = (n: number): number => Math.round(n * 100) / 100;

type VolumeSet = Pick<workout.SetLog, 'loadKg' | 'reps' | 'addedLoadKg' | 'isWarmup'>;

/** Load × reps of one set (external + belt load; bodyweight is not counted). Warm-ups → 0. */
export function setVolumeKg(set: VolumeSet): number {
  if (set.isWarmup || set.reps == null || set.reps <= 0) return 0;
  return ((set.loadKg ?? 0) + (set.addedLoadKg ?? 0)) * set.reps;
}

/** Duration, work sets, reps and volume of any list of done sets. */
export function totalsOf(startedAt: string, endedAt: string | null, sets: readonly VolumeSet[]): SessionTotals {
  const start = Date.parse(startedAt);
  const end = endedAt ? Date.parse(endedAt) : Number.NaN;
  const work = sets.filter((s) => !s.isWarmup);
  return {
    durationSec: Number.isFinite(start) && Number.isFinite(end) ? Math.max(0, Math.round((end - start) / 1000)) : null,
    setsDone: work.length,
    reps: work.reduce((a, s) => a + Math.max(0, s.reps ?? 0), 0),
    volumeKg: round2(work.reduce((a, s) => a + setVolumeKg(s), 0)),
  };
}

const byPriority = (a: workout.PersonalRecordHit, b: workout.PersonalRecordHit) =>
  RECORD_PRIORITY.indexOf(a.kind) - RECORD_PRIORITY.indexOf(b.kind);

/** Everything the summary screen shows about one session. */
export function summarizeSession(input: SummaryInput, previous: BestsBySlug = {}): WorkoutSummary {
  // The same exercise can appear twice (added again from the library): merge by slug.
  const groups = new Map<string, { plannedSets: number | null; sets: workout.SetLog[] }>();
  for (const ex of input.exercises) {
    const g = groups.get(ex.slug);
    if (!g) {
      groups.set(ex.slug, { plannedSets: ex.plannedSets, sets: [...ex.sets] });
    } else {
      g.plannedSets = g.plannedSets === null || ex.plannedSets === null ? null : g.plannedSets + ex.plannedSets;
      g.sets.push(...ex.sets);
    }
  }

  const exercises: ExerciseSummary[] = [...groups].map(([slug, g]) => {
    const totals = totalsOf(input.startedAt, null, g.sets);
    const best = bestOfLogs(g.sets);
    return {
      slug,
      setsDone: totals.setsDone,
      setsPlanned: g.plannedSets,
      reps: totals.reps,
      volumeKg: totals.volumeKg,
      best: best
        ? { loadKg: best.set.loadKg, addedLoadKg: best.set.addedLoadKg ?? null, reps: best.set.reps ?? 0, oneRmKg: best.oneRmKg }
        : null,
      records: workout.detectPersonalRecords(g.sets, previous[slug] ?? {}).sort(byPriority),
    };
  });

  const allSets = [...groups.values()].flatMap((g) => g.sets);
  const totals = totalsOf(input.startedAt, input.endedAt, allSets);
  const skipped = exercises.flatMap((e) =>
    e.setsPlanned !== null && e.setsPlanned > e.setsDone ? [{ slug: e.slug, sets: e.setsPlanned - e.setsDone }] : []
  );
  const plannedKnown = exercises.length > 0 && exercises.every((e) => e.setsPlanned !== null);

  const volume = workout.weeklyVolume(allSets);
  const primaries = new Set(
    exercises.flatMap((e) => (e.setsDone > 0 ? [workout.getExercise(e.slug)?.primaryMuscle] : [])).filter(Boolean)
  );
  const muscles = workout.MUSCLE_CODES.filter((m) => volume.byMuscle[m] > 0)
    .map((muscle) => ({ muscle, sets: volume.byMuscle[muscle], secondaryOnly: !primaries.has(muscle) }))
    .sort((a, b) => b.sets - a.sets);
  const heads: Partial<Record<workout.MuscleHeadCode, number>> = {};
  for (const h of workout.MUSCLE_HEAD_CODES) if (volume.byHead[h] > 0) heads[h] = volume.byHead[h];

  return {
    ...totals,
    setsPlanned: plannedKnown ? exercises.reduce((a, e) => a + (e.setsPlanned ?? 0), 0) : null,
    exercises,
    prExercises: exercises.filter((e) => e.records.length > 0),
    skipped,
    skippedSets: skipped.reduce((a, s) => a + s.sets, 0),
    muscles,
    heads,
  };
}

// ---------------------------------------------------------------------------------------------
// History: previous bests and the previous comparable session

/** Bests per exercise found in earlier sets (each kind's maximum). */
export function bestsFromHistory(logs: readonly workout.SetLog[]): Record<string, workout.PersonalBests> {
  const bySlug = new Map<string, workout.SetLog[]>();
  for (const s of logs) bySlug.set(s.exerciseSlug, [...(bySlug.get(s.exerciseSlug) ?? []), s]);
  const out: Record<string, workout.PersonalBests> = {};
  for (const [slug, sets] of bySlug) {
    const bests: workout.PersonalBests = {};
    for (const hit of workout.detectPersonalRecords(sets, {}, { countFirstAsPr: true })) bests[hit.kind] = hit.value;
    if (Object.keys(bests).length) out[slug] = bests;
  }
  return out;
}

/** Highest value per exercise and kind across sources. */
export function mergeBests(...sources: readonly BestsBySlug[]): Record<string, workout.PersonalBests> {
  const out: Record<string, workout.PersonalBests> = {};
  for (const source of sources) {
    for (const [slug, bests] of Object.entries(source)) {
      const target = (out[slug] ??= {});
      for (const kind of RECORD_PRIORITY) {
        const v = bests[kind];
        const cur = target[kind];
        if (v !== undefined && (cur === undefined || v > cur)) target[kind] = v;
      }
    }
  }
  return out;
}

export interface ComparableRef {
  id: string;
  startedAt: string;
  /** Planned session of the program; null for a quick session. */
  plannedSessionId: string | null;
  /** Planned session name ("Thân trên"): program weeks repeat names with new ids. */
  title: string;
}

/** Same kind of session: same planned session name, or both quick sessions. */
export function isComparable(current: ComparableRef, other: ComparableRef): boolean {
  if (current.id === other.id) return false;
  if (current.plannedSessionId === null) return other.plannedSessionId === null;
  return other.plannedSessionId !== null && other.title === current.title;
}

/** Latest comparable session that started before `current`. */
export function previousComparable<T extends ComparableRef>(list: readonly T[], current: ComparableRef): T | null {
  const start = Date.parse(current.startedAt);
  let best: T | null = null;
  for (const s of list) {
    const t = Date.parse(s.startedAt);
    if (!isComparable(current, s) || !(t < start)) continue;
    if (!best || t > Date.parse(best.startedAt)) best = s;
  }
  return best;
}

export interface TotalsDelta {
  durationSec: number | null;
  setsDone: number;
  volumeKg: number;
  /** Volume change in % of the previous session; null when it had no volume. */
  volumePct: number | null;
}

export function compareTotals(current: SessionTotals, previous: SessionTotals): TotalsDelta {
  return {
    durationSec:
      current.durationSec !== null && previous.durationSec !== null ? current.durationSec - previous.durationSec : null,
    setsDone: current.setsDone - previous.setsDone,
    volumeKg: round2(current.volumeKg - previous.volumeKg),
    volumePct: previous.volumeKg > 0 ? Math.round(((current.volumeKg - previous.volumeKg) / previous.volumeKg) * 1000) / 10 : null,
  };
}

// ---------------------------------------------------------------------------------------------
// Sources

/** The running session as summary input (review before saving): every draft set counts as planned. */
export function inputFromActive(active: ActiveSession, endedAt: string): SummaryInput {
  return {
    startedAt: active.startedAt,
    endedAt,
    exercises: active.exercises.map((ex) => ({ slug: ex.slug, plannedSets: ex.sets.length, sets: toSetLogs(ex, active.id) })),
  };
}

/** The running session with its times corrected in the review (WRK-46): start, and the sets left outside. */
export function withReviewWindow(active: ActiveSession, from: SessionWindow, to: SessionWindow): ActiveSession {
  const times = tickedSetTimes(active);
  const moved = new Map(moveSetTimes(times, from, to).map((at, i) => [times[i]!, at]));
  return {
    ...active,
    startedAt: to.startedAt,
    exercises: active.exercises.map((e) => ({
      ...e,
      sets: e.sets.map((s) => (s.done && s.completedAt ? { ...s, completedAt: moved.get(s.completedAt) ?? s.completedAt } : s)),
    })),
  };
}

/** The device's copy of a saved session after "Sửa thời gian". */
export function moveFinished(session: FinishedSession, from: SessionWindow, to: SessionWindow): FinishedSession {
  const times = session.exercises.flatMap((e) => e.sets.map((s) => s.completedAt));
  const moved = moveSetTimes(times, from, to);
  let n = 0;
  return {
    ...session,
    startedAt: to.startedAt,
    endedAt: to.endedAt,
    exercises: session.exercises.map((e) => ({ ...e, sets: e.sets.map((s) => ({ ...s, completedAt: moved[n++]! })) })),
  };
}

/** Completion time of every ticked set, oldest first. */
export function tickedSetTimes(active: Pick<ActiveSession, 'exercises'>): string[] {
  return active.exercises
    .flatMap((e) => e.sets.flatMap((s) => (s.done && s.completedAt ? [s.completedAt] : [])))
    .sort((a, b) => Date.parse(a) - Date.parse(b));
}

export function inputFromFinished(session: FinishedSession): SummaryInput {
  return { startedAt: session.startedAt, endedAt: session.endedAt, exercises: session.exercises };
}

/** Server sets → summary input, one exercise per slug in the order they were first trained. */
export function inputFromSets(startedAt: string, endedAt: string, sets: readonly workout.SetLog[]): SummaryInput {
  const order: string[] = [];
  const bySlug = new Map<string, workout.SetLog[]>();
  for (const s of [...sets].sort((a, b) => Date.parse(a.completedAt) - Date.parse(b.completedAt))) {
    if (!bySlug.has(s.exerciseSlug)) order.push(s.exerciseSlug);
    bySlug.set(s.exerciseSlug, [...(bySlug.get(s.exerciseSlug) ?? []), s]);
  }
  return { startedAt, endedAt, exercises: order.map((slug) => ({ slug, plannedSets: null, sets: bySlug.get(slug) ?? [] })) };
}

/** Normalises a typed note: trimmed, at most `NOTE_MAX_LENGTH` characters, null when empty. */
export function cleanNote(note: string | null | undefined): string | null {
  const v = note?.trim().slice(0, NOTE_MAX_LENGTH) ?? '';
  return v ? v : null;
}

/** Record kept on the device when the running session is saved. */
export function finishedFromActive(active: ActiveSession, endedAt: string): FinishedSession {
  return {
    id: active.id,
    local: active.local,
    title: active.title,
    startedAt: active.startedAt,
    endedAt,
    plannedSessionId: active.plannedSessionId,
    profileKind: active.profileKind,
    exercises: inputFromActive(active, endedAt).exercises.map((e) => ({
      slug: e.slug,
      plannedSets: e.plannedSets ?? 0,
      sets: [...e.sets],
    })),
    rpe: active.rpe ?? null,
    note: cleanNote(active.note),
  };
}
