/**
 * WRK-44 – the weekly training report: what was trained in a Monday–Sunday week against the plan,
 * sets per muscle, compound / isolation, and at most three hints for the next week.
 *
 * Sets per muscle use the 10–20 sets a week target of `volume.ts` (Schoenfeld 2017, Pelland 2026).
 * How a muscle is tagged and which hints show up are our own rules. Nothing here changes a program.
 */
import { CURATED_EXERCISES, getExercise } from './catalog/exercises';
import { MUSCLE_CODES, MUSCLES } from './catalog/muscles';
import { isAvailable } from './backup';
import { isWorkingSet, setTonnageKg } from './report';
import { PRIMARY_STIMULUS, muscleStimulus } from './stimulus';
import { addDays, isoWeekday, startOfWeek, type LocalDate } from '../time/dates';
import type { EquipmentCode, MuscleCode, MuscleGroupCode, SetLog } from './types';
import { defaultVolumeTarget, isEffectiveSet } from './volume';

/** Listed without a warning: other exercises train them along, few plans target them. */
export const MINOR_MUSCLES: readonly MuscleCode[] = ['forearms', 'traps', 'obliques', 'adductors', 'lower_back'];

/** On Monday the week that just ended, else the running one. */
export function defaultReportWeek(today: LocalDate): LocalDate {
  const monday = startOfWeek(today);
  return isoWeekday(today) === 1 ? addDays(monday, -7) : monday;
}

export interface PlanDay {
  /** Planned session id. */
  id: string;
  name: string;
  /** Null in rotation programs (no fixed weekday). */
  date: LocalDate | null;
  exercises: readonly { exerciseSlug: string; sets: number }[];
}

/**
 * The plan a week is measured against. A program can be replaced in the middle of a week: the
 * workouts already done point to sessions of the old one, and the new one only holds what was left.
 * So: every planned session that was trained, plus the scheduled ones that were not. A trained
 * session from outside this week's schedule stands in for a scheduled one with the same name.
 */
export function resolvePlan(trained: readonly PlanDay[], scheduled: readonly PlanDay[]): PlanDay[] {
  const done = new Map(trained.map((p) => [p.id, p]));
  const left = scheduled.filter((p) => !done.has(p.id));
  for (const p of done.values()) {
    if (scheduled.some((s) => s.id === p.id)) continue;
    const twin = left.findIndex((s) => s.name === p.name);
    if (twin >= 0) left.splice(twin, 1);
  }
  return [...done.values(), ...left];
}

export interface ReportSession {
  id: string;
  date: LocalDate;
  minutes: number;
  plannedId: string | null;
  name: string | null;
  /** Sets of the planned session, null for a free workout. */
  plannedSets: number | null;
}

export interface WeekTotals {
  sessions: number;
  sets: number;
  tonnageKg: number;
  minutes: number;
  /** Distinct exercises. */
  exercises: number;
}

export interface ReportDay {
  /** Null = planned but not trained. */
  sessionId: string | null;
  date: LocalDate | null;
  name: string | null;
  sets: number;
  plannedSets: number | null;
  minutes: number;
  tonnageKg: number;
  exercises: number;
}

export type MuscleLevel = 'none' | 'low' | 'in' | 'high';
/** Under the target because: sessions were cut short / the plan is too small / it is not in the plan. */
export type MuscleGap = 'not_done' | 'plan_low' | 'plan_none';

export interface ReportMuscle {
  muscle: MuscleCode;
  /** Effective sets: direct 1, assisting ½. */
  sets: number;
  direct: number;
  assisting: number;
  /** Same count for the plan, null without a plan. */
  planned: number | null;
  level: MuscleLevel;
  gap: MuscleGap | null;
  compound: number;
  isolation: number;
  plannedIsolation: number;
}

export interface WeekReport {
  week: LocalDate;
  /** Last day of the week, or today in the running week. */
  through: LocalDate;
  running: boolean;
  totals: WeekTotals;
  /** The week before, up to the same weekday when the week is still running. */
  previous: WeekTotals;
  planned: { sessions: number; sets: number } | null;
  days: ReportDay[];
  muscles: ReportMuscle[];
  minor: { muscle: MuscleCode; sets: number }[];
  compound: number;
  isolation: number;
}

export interface WeekReportInput {
  /** Monday. */
  week: LocalDate;
  today: LocalDate;
  /** Sets of completed sessions; sets of other sessions are ignored. */
  sets: readonly SetLog[];
  sessions: readonly ReportSession[];
  /** Planned sessions of this week, null without a program that week. */
  plan: readonly PlanDay[] | null;
}

const sumSets = (day: Pick<PlanDay, 'exercises'>): number => day.exercises.reduce((n, e) => n + e.sets, 0);

export function weekReport({ week, today, sets, sessions, plan }: WeekReportInput): WeekReport {
  const end = addDays(week, 6);
  const running = today >= week && today < end;
  const through = running ? today : end;
  const bySession = new Map<string, SetLog[]>();
  for (const s of sets) {
    if (!s.sessionId || !getExercise(s.exerciseSlug)) continue;
    const list = bySession.get(s.sessionId);
    if (list) list.push(s);
    else bySession.set(s.sessionId, [s]);
  }
  const between = (from: LocalDate, to: LocalDate) =>
    sessions
      .map((session) => ({ session, sets: (bySession.get(session.id) ?? []).filter(isWorkingSet) }))
      .filter((x) => x.session.date >= from && x.session.date <= to && x.sets.length > 0)
      .sort((a, b) => a.session.date.localeCompare(b.session.date));
  const totalsOf = (list: ReturnType<typeof between>): WeekTotals => {
    const all = list.flatMap((x) => x.sets);
    return {
      sessions: list.length,
      sets: all.length,
      tonnageKg: tonnage(all),
      minutes: Math.round(list.reduce((n, x) => n + x.session.minutes, 0)),
      exercises: new Set(all.map((s) => s.exerciseSlug)).size,
    };
  };

  const current = between(week, end);
  const trained: ReportDay[] = current.map(({ session, sets: own }) => ({
    sessionId: session.id,
    date: session.date,
    name: session.name,
    sets: own.length,
    plannedSets: session.plannedSets,
    minutes: Math.round(session.minutes),
    tonnageKg: tonnage(own),
    exercises: new Set(own.map((s) => s.exerciseSlug)).size,
  }));
  const done = new Set(current.map((x) => x.session.plannedId));
  const missed: ReportDay[] = (plan ?? [])
    .filter((p) => !done.has(p.id) && (p.date ? p.date < today : end < today))
    .map((p) => ({ sessionId: null, date: p.date, name: p.name, sets: 0, plannedSets: sumSets(p), minutes: 0, tonnageKg: 0, exercises: 0 }));
  // Rotation sessions have no date: they close the list.
  const days = [...trained, ...missed].sort((a, b) => (a.date ?? '9999').localeCompare(b.date ?? '9999'));

  const own = tally(current.flatMap((x) => x.sets.filter(isEffectiveSet).map((s) => ({ slug: s.exerciseSlug, sets: 1 }))));
  const planned = plan ? tally(planRows(plan)) : null;
  const muscles = MUSCLE_CODES.filter((m) => !MINOR_MUSCLES.includes(m)).map((muscle): ReportMuscle => {
    const c = own[muscle];
    const p = planned?.[muscle] ?? null;
    const { setsMin, setsMax } = defaultVolumeTarget(muscle);
    const level: MuscleLevel = c.total === 0 ? 'none' : c.total < setsMin ? 'low' : c.total <= setsMax ? 'in' : 'high';
    const under = level === 'none' || level === 'low';
    return {
      muscle,
      sets: round1(c.total),
      direct: c.compound + c.isolation,
      assisting: round1(c.total - c.compound - c.isolation),
      planned: p ? round1(p.total) : null,
      level,
      gap: !p || !under ? null : p.total >= setsMin ? 'not_done' : p.total > 0 ? 'plan_low' : 'plan_none',
      compound: c.compound,
      isolation: c.isolation,
      plannedIsolation: p?.isolation ?? 0,
    };
  });

  return {
    week,
    through,
    running,
    totals: totalsOf(current),
    previous: totalsOf(between(addDays(week, -7), addDays(through, -7))),
    planned: plan ? { sessions: plan.length, sets: plan.reduce((n, p) => n + sumSets(p), 0) } : null,
    days,
    muscles,
    minor: MINOR_MUSCLES.map((muscle) => ({ muscle, sets: round1(own[muscle].total) })),
    compound: MUSCLE_CODES.reduce((n, m) => n + own[m].compound, 0),
    isolation: MUSCLE_CODES.reduce((n, m) => n + own[m].isolation, 0),
  };
}

/** Sessions of the week trained under `share` of their planned sets, in week order. */
export function shortDays(report: WeekReport, share: number): ReportDay[] {
  return report.days.filter((d) => !!d.plannedSets && d.sets / d.plannedSets < share);
}

/** A muscle trained with compound moves only although the plan has isolation sets for it. */
export function missingIsolation(report: WeekReport): ReportMuscle | null {
  return (
    report.muscles
      .filter((m) => m.compound > 0 && m.isolation === 0 && m.plannedIsolation > 0)
      .sort((a, b) => b.plannedIsolation - a.plannedIsolation)[0] ?? null
  );
}

export type WeekTip =
  /** Sessions were cut short: finish them, the plan itself is enough. */
  | { kind: 'finish'; days: string[]; muscles: ReportMuscle[] }
  /** The plan has too few sets for a muscle: one exercise to add, and the day it fits. */
  | { kind: 'add'; muscle: MuscleCode; planned: number; exerciseSlug: string; dayId: string; dayName: string };

const MAX_TIPS = 3;
/** Under half of the planned sets = cut short. */
const CUT_SHORT = 0.5;

type Region = 'upper' | 'lower' | 'core';
const REGION: Readonly<Partial<Record<MuscleGroupCode, Region>>> = { legs: 'lower', glutes: 'lower', abs: 'core' };
const regionOf = (m: MuscleCode): Region => REGION[MUSCLES[m].groupCode] ?? 'upper';

/**
 * Hints for the week after `report`. `nextPlan` is the plan of that week as it stands now, so a
 * muscle the user has already added sets for is not suggested again.
 */
export function weekTips(
  report: WeekReport,
  nextPlan: readonly PlanDay[],
  availableEquipment?: readonly EquipmentCode[],
): WeekTip[] {
  if (nextPlan.length === 0) return [];
  const tips: WeekTip[] = [];
  const names = shortDays(report, CUT_SHORT)
    .sort((a, b) => a.sets / a.plannedSets! - b.sets / b.plannedSets!)
    .slice(0, 2)
    .sort((a, b) => (a.date ?? '').localeCompare(b.date ?? ''))
    .flatMap((d) => (d.name ? [d.name] : []));
  if (names.length > 0) {
    // Only what those sessions train: mid-week, the muscles of the days to come are not "cut short".
    const cut = nextPlan.filter((d) => names.includes(d.name));
    const trains = tally(planRows(cut.length > 0 ? cut : nextPlan));
    const muscles = report.muscles
      .filter((m) => m.gap === 'not_done' && trains[m.muscle].total > 0)
      .sort((a, b) => a.sets / a.planned! - b.sets / b.planned!)
      .slice(0, 2);
    tips.push({ kind: 'finish', days: names, muscles });
  }

  const next = tally(planRows(nextPlan));
  const inPlan = new Set(nextPlan.flatMap((d) => d.exercises.map((e) => e.exerciseSlug)));
  const low = report.muscles
    .filter((m) => (m.gap === 'plan_low' || m.gap === 'plan_none') && next[m.muscle].total < defaultVolumeTarget(m.muscle).setsMin)
    .sort((a, b) => next[a.muscle].total - next[b.muscle].total);
  for (const { muscle } of low) {
    if (tips.length >= MAX_TIPS) break;
    const exercise = exerciseFor(muscle, inPlan, availableEquipment);
    const day = dayFor(muscle, nextPlan);
    if (!exercise || !day) continue;
    tips.push({ kind: 'add', muscle, planned: round1(next[muscle].total), exerciseSlug: exercise, dayId: day.id, dayName: day.name });
  }
  return tips;
}

/** A simple isolation move that is not in the plan yet; loaded ones first, they can progress in kg. */
function exerciseFor(muscle: MuscleCode, inPlan: ReadonlySet<string>, available?: readonly EquipmentCode[]): string | null {
  const score = (e: (typeof CURATED_EXERCISES)[number]): number =>
    (e.mechanic === 'isolation' ? 4 : 0) + (e.loadStepKg !== null ? 2 : 0) + (e.level === 'beginner' ? 1 : e.level === 'advanced' ? -4 : 0);
  return (
    CURATED_EXERCISES.filter(
      (e) => e.primaryMuscle === muscle && e.category === 'strength' && e.measure === 'reps' && !inPlan.has(e.slug) && isAvailable(e, available),
    ).sort((a, b) => score(b) - score(a))[0]?.slug ?? null
  );
}

/**
 * The day an extra exercise fits best: one that does not train the muscle directly yet, that already
 * works it along (rows for the rear delts), then one of the same body region, then the shortest.
 */
function dayFor(muscle: MuscleCode, plan: readonly PlanDay[]): PlanDay | null {
  const region = regionOf(muscle);
  const scored = plan.map((day) => {
    let direct = 0;
    let assisting = 0;
    let sameRegion = 0;
    for (const e of day.exercises) {
      const main = getExercise(e.exerciseSlug)?.primaryMuscle;
      if (!main) continue;
      if (main === muscle) direct += e.sets;
      else if (muscleStimulus(e.exerciseSlug).has(muscle)) assisting += e.sets;
      if (regionOf(main) === region) sameRegion += e.sets;
    }
    const total = sumSets(day);
    return { day, direct, assisting, fits: region === 'core' || sameRegion * 2 >= total ? 1 : 0, total };
  });
  scored.sort((a, b) => a.direct - b.direct || b.fits - a.fits || b.assisting - a.assisting || a.total - b.total);
  return scored[0]?.day ?? null;
}

interface MuscleTally {
  /** Direct 1, assisting ½. */
  total: number;
  compound: number;
  isolation: number;
}

const planRows = (plan: readonly PlanDay[]): { slug: string; sets: number }[] =>
  plan.flatMap((p) => p.exercises.map((e) => ({ slug: e.exerciseSlug, sets: e.sets })));

function tally(rows: readonly { slug: string; sets: number }[]): Record<MuscleCode, MuscleTally> {
  const out = Object.fromEntries(MUSCLE_CODES.map((m) => [m, { total: 0, compound: 0, isolation: 0 }])) as Record<MuscleCode, MuscleTally>;
  for (const r of rows) {
    const ex = getExercise(r.slug);
    if (!ex) continue;
    for (const [m, v] of muscleStimulus(r.slug)) {
      out[m].total += v * r.sets;
      if (v === PRIMARY_STIMULUS) out[m][ex.mechanic] += r.sets;
    }
  }
  return out;
}

const tonnage = (sets: readonly SetLog[]): number => round1(sets.reduce((n, s) => n + setTonnageKg(s), 0));

function round1(n: number): number {
  return Math.round(n * 10) / 10;
}
