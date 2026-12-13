/**
 * Train tab "30 ngày qua" – Khối lượng view (WRK-27): one point per day with working sets,
 * distinct exercises, minutes and estimated net kcal, the 30-day totals against the 30 days
 * before, the average per session and weekly working sets per muscle group (10–20 range).
 * Pure functions, unit tested in `__tests__/trainVolume.test.ts`. Working sets, session minutes
 * and kcal use the same rules as `stats.ts` (`workout.isWorkingSet`, 3.5 MET weights estimate,
 * cardio device → speed → heart rate → MET), so the tiles and this view always agree.
 */
import { health, time, workout } from '@aurafit/core';

import { WINDOW_DAYS, cardioEnergy, gymSessionKcal, pctChange, type EnergyBody, type GymSession } from './stats';

type LocalDate = string;

// ---------------------------------------------------------------------------------------------
// Muscle groups

/** Six groups for "Theo nhóm cơ": chest, back, shoulders, arms, legs (thighs, glutes, calves), core. */
export const MUSCLE_GROUPS = ['chest', 'back', 'shoulders', 'arms', 'legs', 'core'] as const;
export type MuscleGroup = (typeof MUSCLE_GROUPS)[number];

/** Catalog muscle (`exercises.primary_muscle`) → group. */
export const MUSCLE_GROUP_OF: Readonly<Record<workout.MuscleCode, MuscleGroup>> = {
  chest: 'chest',
  lats: 'back',
  upper_back: 'back',
  lower_back: 'back',
  traps: 'back',
  front_delts: 'shoulders',
  side_delts: 'shoulders',
  rear_delts: 'shoulders',
  biceps: 'arms',
  triceps: 'arms',
  forearms: 'arms',
  quads: 'legs',
  hamstrings: 'legs',
  glutes: 'legs',
  adductors: 'legs',
  calves: 'legs',
  abs: 'core',
  obliques: 'core',
};

/** Suggested weekly working sets per group (PO decision 13/12/2026). */
export const GROUP_WEEKLY_RANGE = { min: 10, max: 20 } as const;

/** Group of an exercise by its primary muscle; null for exercises outside the catalog. */
export function muscleGroupOf(slug: string): MuscleGroup | null {
  const ex = workout.getExercise(slug);
  return ex ? MUSCLE_GROUP_OF[ex.primaryMuscle] : null;
}

// ---------------------------------------------------------------------------------------------
// Output

export const VOLUME_METRICS = ['sets', 'exercises', 'minutes', 'kcal'] as const;
export type VolumeMetric = (typeof VOLUME_METRICS)[number];

/** What a day shows: weights win over cardio (cardio still adds its minutes / kcal). */
export type VolumeDayKind = 'gym' | 'cardio' | 'missed' | 'today' | 'rest';

export interface VolumeDay {
  date: LocalDate;
  isToday: boolean;
  kind: VolumeDayKind;
  gym: boolean;
  cardio: boolean;
  /** A scheduled weights day in the past without weights (same rule as the calendar). */
  missed: boolean;
  workingSets: number;
  /** Distinct exercises with a working set. */
  exercises: number;
  gymMinutes: number;
  cardioMinutes: number;
  /** Estimated net kcal; null without weight / BMR (or a session it cannot estimate). */
  gymKcal: number | null;
  cardioKcal: number | null;
  gymSessions: number;
  cardioSessions: number;
  /** Groups of the day's working sets, most sets first (at most 3) – the session label. */
  groups: MuscleGroup[];
  /** Cardio activities of the day, in logged order (distinct). */
  cardioActivities: health.CardioActivity[];
  cardioDistanceM: number;
}

export interface VolumeTotals {
  workingSets: number;
  /** Σ distinct exercises per day. */
  exercises: number;
  gymMinutes: number;
  cardioMinutes: number;
  minutes: number;
  gymKcal: number | null;
  cardioKcal: number | null;
  kcal: number | null;
  /** Days with weights (one bar each). */
  gymDays: number;
  cardioSessions: number;
  /** gymDays + cardioSessions. */
  sessions: number;
}

export interface PerSession {
  /** Total ÷ sessions of the metric (weights only for sets / exercises). */
  avg: number | null;
  max: number | null;
  min: number | null;
  /** Minutes / kcal: weights and cardio averages separately. */
  gymAvg: number | null;
  cardioAvg: number | null;
}

export interface MuscleGroupVolume {
  group: MuscleGroup;
  /** Working sets in the 30 days (primary muscle only, each set once). */
  sets: number;
  /** sets ÷ (30 / 7), 0.1. */
  perWeek: number;
  zone: 'below' | 'in' | 'above';
}

export interface Volume30 {
  from: LocalDate;
  to: LocalDate;
  prevFrom: LocalDate;
  prevTo: LocalDate;
  /** `WINDOW_DAYS` points, oldest first, ending today. */
  days: VolumeDay[];
  current: VolumeTotals;
  previous: VolumeTotals;
  /** Change vs the previous 30 days per metric, % (null without data to compare). */
  change: Record<VolumeMetric, number | null>;
  perSession: Record<VolumeMetric, PerSession>;
  missed: number;
  /** All six groups, most sets first. */
  groups: MuscleGroupVolume[];
  /** Working sets counted in `groups` (catalog exercises only). */
  groupedSets: number;
  /** Weeks in the window (30 / 7). */
  weeks: number;
}

export interface VolumeInput {
  today: LocalDate;
  timeZone: string;
  sets: readonly workout.SetLog[];
  gymSessions: readonly GymSession[];
  cardio: readonly health.CardioSession[];
  body: EnergyBody;
  scheduled?: ReadonlySet<LocalDate>;
}

// ---------------------------------------------------------------------------------------------
// Helpers

const round1 = (n: number): number => Math.round(n * 10) / 10;
const pos = (n: number | null | undefined): n is number => typeof n === 'number' && Number.isFinite(n) && n > 0;

/** Weights and cardio parts of a day for one metric (cardio has no sets / exercises). */
export function metricParts(day: VolumeDay, metric: VolumeMetric): { gym: number; cardio: number } {
  switch (metric) {
    case 'sets':
      return { gym: day.workingSets, cardio: 0 };
    case 'exercises':
      return { gym: day.exercises, cardio: 0 };
    case 'minutes':
      return { gym: day.gymMinutes, cardio: day.cardioMinutes };
    case 'kcal':
      return { gym: day.gymKcal ?? 0, cardio: day.cardioKcal ?? 0 };
  }
}

export function metricTotal(t: VolumeTotals, metric: VolumeMetric): number | null {
  switch (metric) {
    case 'sets':
      return t.workingSets;
    case 'exercises':
      return t.exercises;
    case 'minutes':
      return t.minutes;
    case 'kcal':
      return t.kcal;
  }
}

/** Days that have something to read out (weights or cardio), for the ‹ › stepper. */
export function activeDayIndexes(days: readonly VolumeDay[]): number[] {
  const out: number[] = [];
  days.forEach((d, i) => {
    if (d.gym || d.cardio) out.push(i);
  });
  return out;
}

/** Next / previous active day from `current` (−1 / +1), or `current` when there is none. */
export function stepActive(days: readonly VolumeDay[], current: number, dir: -1 | 1): number {
  const list = activeDayIndexes(days);
  if (dir < 0) {
    for (let i = list.length - 1; i >= 0; i--) if (list[i]! < current) return list[i]!;
  } else {
    for (const i of list) if (i > current) return i;
  }
  return current;
}

const addNullable = (a: number | null, b: number | null): number | null => (a === null || b === null ? null : a + b);

// ---------------------------------------------------------------------------------------------
// Main

/** The Khối lượng view of the 30 days ending `today` (WRK-27). */
export function buildVolume30(input: VolumeInput): Volume30 {
  const { today, timeZone: tz, body } = input;
  const from = time.addDays(today, -(WINDOW_DAYS - 1));
  const prevTo = time.addDays(from, -1);
  const prevFrom = time.addDays(prevTo, -(WINDOW_DAYS - 1));
  const scheduled = input.scheduled ?? new Set<LocalDate>();
  const kcalKnown = pos(body.bmrKcal);

  // Working sets by local date.
  const setsOn = new Map<LocalDate, workout.SetLog[]>();
  for (const s of input.sets) {
    if (!workout.isWorkingSet(s)) continue;
    const date = time.localDate(s.completedAt, tz);
    if (date < prevFrom || date > today) continue;
    const list = setsOn.get(date);
    if (list) list.push(s);
    else setsOn.set(date, [s]);
  }
  const gymOn = new Map<LocalDate, GymSession[]>();
  for (const g of input.gymSessions) {
    const list = gymOn.get(g.date);
    if (list) list.push(g);
    else gymOn.set(g.date, [g]);
  }
  const cardioOn = new Map<LocalDate, health.CardioSession[]>();
  // Oldest first so the activities read in logged order (the query returns newest first).
  for (const c of [...input.cardio].reverse()) {
    const list = cardioOn.get(c.localDate);
    if (list) list.push(c);
    else cardioOn.set(c.localDate, [c]);
  }

  const dayOf = (date: LocalDate): VolumeDay => {
    const sets = setsOn.get(date) ?? [];
    const gyms = gymOn.get(date) ?? [];
    const cardios = cardioOn.get(date) ?? [];
    const gym = sets.length > 0 || gyms.length > 0;
    const cardio = cardios.length > 0;
    const isToday = date === today;
    const missed = scheduled.has(date) && !gym && date < today;

    const byGroup = new Map<MuscleGroup, number>();
    for (const s of sets) {
      const g = muscleGroupOf(s.exerciseSlug);
      if (g) byGroup.set(g, (byGroup.get(g) ?? 0) + 1);
    }
    const groups = [...byGroup.entries()]
      .sort((a, b) => b[1] - a[1] || MUSCLE_GROUPS.indexOf(a[0]) - MUSCLE_GROUPS.indexOf(b[0]))
      .slice(0, 3)
      .map(([g]) => g);

    let gymKcal: number | null = kcalKnown ? 0 : null;
    for (const g of gyms) gymKcal = addNullable(gymKcal, gymSessionKcal(g.durationMin, body));
    let cardioKcal: number | null = kcalKnown ? 0 : null;
    for (const c of cardios) {
      const e = cardioEnergy(c, body);
      cardioKcal = addNullable(cardioKcal, e ? e.netKcal : null);
    }

    return {
      date,
      isToday,
      kind: gym ? 'gym' : cardio ? 'cardio' : missed ? 'missed' : isToday ? 'today' : 'rest',
      gym,
      cardio,
      missed,
      workingSets: sets.length,
      exercises: new Set(sets.map((s) => s.exerciseSlug)).size,
      gymMinutes: Math.round(gyms.reduce((sum, g) => sum + Math.max(0, g.durationMin), 0)),
      cardioMinutes: Math.round(cardios.reduce((sum, c) => sum + Math.max(0, c.durationMin), 0)),
      gymKcal,
      cardioKcal,
      gymSessions: gyms.length,
      cardioSessions: cardios.length,
      groups,
      cardioActivities: [...new Set(cardios.map((c) => c.activity))],
      cardioDistanceM: cardios.reduce((sum, c) => sum + (pos(c.distanceM) ? c.distanceM : 0), 0),
    };
  };

  const totalsOf = (days: readonly VolumeDay[]): VolumeTotals => {
    const t: VolumeTotals = {
      workingSets: 0,
      exercises: 0,
      gymMinutes: 0,
      cardioMinutes: 0,
      minutes: 0,
      gymKcal: kcalKnown ? 0 : null,
      cardioKcal: kcalKnown ? 0 : null,
      kcal: null,
      gymDays: 0,
      cardioSessions: 0,
      sessions: 0,
    };
    for (const d of days) {
      t.workingSets += d.workingSets;
      t.exercises += d.exercises;
      t.gymMinutes += d.gymMinutes;
      t.cardioMinutes += d.cardioMinutes;
      if (d.gym) t.gymDays += 1;
      t.cardioSessions += d.cardioSessions;
      if (d.gymSessions > 0) t.gymKcal = addNullable(t.gymKcal, d.gymKcal);
      if (d.cardioSessions > 0) t.cardioKcal = addNullable(t.cardioKcal, d.cardioKcal);
    }
    t.minutes = t.gymMinutes + t.cardioMinutes;
    t.kcal = addNullable(t.gymKcal, t.cardioKcal);
    t.sessions = t.gymDays + t.cardioSessions;
    return t;
  };

  const days = time.datesBetween(from, today).map(dayOf);
  const prevDays = time.datesBetween(prevFrom, prevTo).map(dayOf);
  const current = totalsOf(days);
  const previous = totalsOf(prevDays);

  const change = Object.fromEntries(
    VOLUME_METRICS.map((m) => [m, pctChange(metricTotal(current, m), metricTotal(previous, m))]),
  ) as Record<VolumeMetric, number | null>;

  // Average per session: weights days for sets / exercises; every session for minutes / kcal.
  const avg = (sum: number | null, n: number) => (sum === null || n === 0 ? null : round1(sum / n));
  const spread = (values: number[]) =>
    values.length ? { max: Math.max(...values), min: Math.min(...values) } : { max: null, min: null };
  const gymDays = days.filter((d) => d.gym);
  const activeDays = days.filter((d) => d.gym || d.cardio);
  const perSession: Record<VolumeMetric, PerSession> = {
    sets: {
      avg: avg(current.workingSets, current.gymDays),
      ...spread(gymDays.map((d) => d.workingSets)),
      gymAvg: avg(current.workingSets, current.gymDays),
      cardioAvg: null,
    },
    exercises: {
      avg: avg(current.exercises, current.gymDays),
      ...spread(gymDays.map((d) => d.exercises)),
      gymAvg: avg(current.exercises, current.gymDays),
      cardioAvg: null,
    },
    minutes: {
      avg: avg(current.minutes, current.sessions),
      ...spread(activeDays.map((d) => d.gymMinutes + d.cardioMinutes)),
      gymAvg: avg(current.gymMinutes, current.gymDays),
      cardioAvg: avg(current.cardioMinutes, current.cardioSessions),
    },
    kcal: {
      avg: avg(current.kcal, current.sessions),
      ...(current.kcal === null ? { max: null, min: null } : spread(activeDays.map((d) => (d.gymKcal ?? 0) + (d.cardioKcal ?? 0)))),
      gymAvg: avg(current.gymKcal, current.gymDays),
      cardioAvg: avg(current.cardioKcal, current.cardioSessions),
    },
  };

  // Weekly working sets per group over the window.
  const weeks = WINDOW_DAYS / 7;
  const groupSets = new Map<MuscleGroup, number>(MUSCLE_GROUPS.map((g) => [g, 0]));
  let groupedSets = 0;
  for (const d of days) {
    for (const s of setsOn.get(d.date) ?? []) {
      const g = muscleGroupOf(s.exerciseSlug);
      if (!g) continue;
      groupSets.set(g, (groupSets.get(g) ?? 0) + 1);
      groupedSets += 1;
    }
  }
  const groups: MuscleGroupVolume[] = MUSCLE_GROUPS.map((group) => {
    const sets = groupSets.get(group) ?? 0;
    const perWeek = round1(sets / weeks);
    const zone = perWeek < GROUP_WEEKLY_RANGE.min ? 'below' : perWeek > GROUP_WEEKLY_RANGE.max ? 'above' : 'in';
    return { group, sets, perWeek, zone } as const;
  }).sort((a, b) => b.sets - a.sets || MUSCLE_GROUPS.indexOf(a.group) - MUSCLE_GROUPS.indexOf(b.group));

  return {
    from,
    to: today,
    prevFrom,
    prevTo,
    days,
    current,
    previous,
    change,
    perSession,
    missed: days.filter((d) => d.missed).length,
    groups,
    groupedSets,
    weeks,
  };
}
