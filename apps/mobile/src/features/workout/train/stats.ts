/**
 * Train tab v2 (WRK-25): 30-day training statistics for the metric tiles, their detail sheets, the
 * heat calendar and the mini cards. Pure functions over logged sets, gym sessions and cardio
 * sessions, unit tested in `__tests__/trainStats.test.ts`. Every formula comes from
 * `@aurafit/core`: working sets and tonnage (`workout.isWorkingSet`, `setTonnageKg`, BR-1), Epley
 * 1RM (`bestEstimatedOneRm`, BR-2), net session kcal (`health.sessionEnergy`, HLT-08 BR-1…BR-3),
 * the big-day bonus (`nutrition.activityBonus` / `usualActivityKcal`, HLT-08 BR-4…BR-6) and the
 * weight trend (`health.weightTrend`).
 */
import { health, nutrition, time, workout } from '@aurafit/core';

import { programWeek } from '../plan';

type LocalDate = string;

/** Length of the statistics window and of the comparison window before it (BR-4). */
export const WINDOW_DAYS = 30;
/** Weeks in the line charts (volume, 1RM) and in the bar charts (sets, hours, days). */
export const CHART_WEEKS = 8;
export const BAR_WEEKS = 4;
/** Longest believable weights session; a session left open longer falls back to its sets. */
export const MAX_GYM_MIN = 240;
/** Minutes per planned weights session for the "usual day" fallback (research 06 §5: 4 × 60 min). */
export const PLANNED_GYM_MIN = 60;
/** Days the "usual day" looks back over (HLT-08 BR-5). */
const USUAL_WINDOW = nutrition.USUAL_ACTIVITY_WINDOW_DAYS;

const pos = (n: number | null | undefined): n is number => typeof n === 'number' && Number.isFinite(n) && n > 0;
const round1 = (n: number): number => Math.round(n * 10) / 10;
const MIN_MS = 60_000;

// ---------------------------------------------------------------------------------------------
// Inputs

export interface GymSession {
  id: string;
  date: LocalDate;
  durationMin: number;
}

/** A `workout_sessions` row (completed) as read by `useGymSessions`. */
export interface GymSessionRow {
  id: string;
  localDate: LocalDate;
  startedAt: string;
  endedAt: string | null;
}

/** Body data for net kcal (HLT-08): weight and BMR are required, the rest refines cardio. */
export interface EnergyBody {
  weightKg: number | null;
  bmrKcal: number | null;
  age?: number | null;
  restHr?: number | null;
  hrMax?: number | null;
}

/** Minimal program shape for the schedule (weekday mode only). */
export interface ScheduleProgram {
  scheduleMode: 'weekday' | 'rotation';
  startedOn: LocalDate;
  totalWeeks: number;
  sessions: readonly { weekNo: number; dayOfWeek: number | null }[];
}

/** First → last set of each session (ms), keyed by session id (or local date without one). */
function setSpans(sets: readonly workout.SetLog[], timeZone: string): Map<string, { first: number; last: number; date: LocalDate }> {
  const spans = new Map<string, { first: number; last: number; date: LocalDate }>();
  for (const s of sets) {
    const t = Date.parse(s.completedAt);
    if (!Number.isFinite(t)) continue;
    const key = s.sessionId ?? time.localDate(s.completedAt, timeZone);
    const cur = spans.get(key);
    if (!cur) spans.set(key, { first: t, last: t, date: time.localDate(s.completedAt, timeZone) });
    else {
      if (t < cur.first) {
        cur.first = t;
        cur.date = time.localDate(s.completedAt, timeZone);
      }
      cur.last = Math.max(cur.last, t);
    }
  }
  return spans;
}

const clampMin = (min: number): number => Math.max(0, Math.min(MAX_GYM_MIN, Math.round(min)));

/**
 * Server sessions → gym sessions with a duration: end − start, or the span of the session's sets
 * when the end is missing or implausibly long (a session left open), clamped to 0–240 min.
 */
export function gymSessionsFromRows(
  rows: readonly GymSessionRow[],
  sets: readonly workout.SetLog[],
  timeZone: string,
): GymSession[] {
  const spans = setSpans(sets, timeZone);
  return rows.map((r) => {
    const start = Date.parse(r.startedAt);
    const end = r.endedAt ? Date.parse(r.endedAt) : Number.NaN;
    let minutes = Number.isFinite(start) && Number.isFinite(end) ? (end - start) / MIN_MS : Number.NaN;
    if (!Number.isFinite(minutes) || minutes > MAX_GYM_MIN || minutes < 0) {
      const span = spans.get(r.id);
      minutes = span ? (span.last - span.first) / MIN_MS : Number.isFinite(minutes) ? MAX_GYM_MIN : 0;
    }
    return { id: r.id, date: r.localDate, durationMin: clampMin(minutes) };
  });
}

/** Preview mode (sets on this device only): one session per session id, timed by its sets. */
export function gymSessionsFromSets(sets: readonly workout.SetLog[], timeZone: string): GymSession[] {
  return [...setSpans(sets, timeZone).entries()].map(([id, s]) => ({
    id,
    date: s.date,
    durationMin: clampMin((s.last - s.first) / MIN_MS),
  }));
}

/** Weights days the program schedules in [from, to] (weekday programs only; rotation has none). */
export function scheduledGymDates(program: ScheduleProgram | null, from: LocalDate, to: LocalDate): Set<LocalDate> {
  const out = new Set<LocalDate>();
  if (!program || program.scheduleMode !== 'weekday') return out;
  for (const date of time.datesBetween(time.maxDate(from, program.startedOn), to)) {
    const weekNo = programWeek(program.startedOn, date, program.totalWeeks);
    const dow = time.isoWeekday(date);
    if (program.sessions.some((s) => s.weekNo === weekNo && s.dayOfWeek === dow)) out.add(date);
  }
  return out;
}

/** Weekdays (1 = Monday) of the current program week, for "T2, T3, T5, T7". */
export function scheduleWeekdays(program: ScheduleProgram | null, today: LocalDate): number[] {
  if (!program || program.scheduleMode !== 'weekday') return [];
  const weekNo = programWeek(program.startedOn, today, program.totalWeeks);
  const days = program.sessions.filter((s) => s.weekNo === weekNo && s.dayOfWeek !== null).map((s) => s.dayOfWeek as number);
  return [...new Set(days)].sort((a, b) => a - b);
}

// ---------------------------------------------------------------------------------------------
// Session energy (HLT-08)

/** Net kcal of a weights session (2024 Compendium 3.5 MET, "many exercises, 8–15 reps"). */
export function gymSessionKcal(durationMin: number, body: EnergyBody): number | null {
  if (!pos(body.bmrKcal) || !pos(body.weightKg) || !pos(durationMin)) return null;
  return health.sessionEnergy({
    activity: 'gym',
    gymLevel: 'light',
    durationMin,
    weightKg: body.weightKg,
    bmrKcal: body.bmrKcal,
  }).netKcal;
}

/** Net energy of a cardio session (device → speed → heart rate → MET table), null without data. */
export function cardioEnergy(s: health.CardioSession, body: EnergyBody): health.SessionEnergy | null {
  if (!pos(body.bmrKcal)) return null;
  return health.cardioSessionEnergy(s, {
    weightKg: body.weightKg,
    bmrKcal: body.bmrKcal,
    age: body.age,
    restHr: body.restHr,
    hrMax: body.hrMax,
  });
}

/**
 * "Usual day" fallback before 14 days of logs (HLT-08 BR-5, manual source): the program's weekly
 * weights sessions (60 min, light) ÷ 7. Null without a program or body data.
 */
export function plannedUsualFallback(daysPerWeek: number | null | undefined, body: EnergyBody): number | null {
  if (!pos(daysPerWeek) || !pos(body.bmrKcal) || !pos(body.weightKg)) return null;
  const session: health.SessionEnergyInput = {
    activity: 'gym',
    gymLevel: 'light',
    durationMin: PLANNED_GYM_MIN,
    weightKg: body.weightKg,
    bmrKcal: body.bmrKcal,
  };
  return nutrition.plannedUsualKcal(Array.from({ length: Math.round(daysPerWeek) }, () => session));
}

// ---------------------------------------------------------------------------------------------
// Output

export interface WindowTotals {
  /** Distinct days with a weights session, a working set or a cardio session. */
  trainingDays: number;
  gymSessions: number;
  cardioSessions: number;
  workingSets: number;
  tonnageKg: number;
  gymMinutes: number;
  cardioMinutes: number;
  /** Σ net kcal of the sessions; null when weight / BMR are missing. */
  kcal: number | null;
}

export interface DayStat {
  date: LocalDate;
  gym: boolean;
  cardio: boolean;
  /** A scheduled weights day in the past without a weights session. */
  missed: boolean;
  isToday: boolean;
  /** A(d): Σ net kcal that day (null without body data). */
  kcal: number | null;
  /** Food bonus of the day (HLT-08 BR-6); null when the usual day is not known yet. */
  bonusKcal: number | null;
}

export interface WeekStat {
  /** Monday. */
  week: LocalDate;
  current: boolean;
  workingSets: number;
  tonnageKg: number;
  minutes: number;
  trainingDays: number;
  gymSessions: number;
}

export interface LiftBest {
  slug: string;
  oneRmKg: number;
  loadKg: number;
  reps: number;
  date: LocalDate;
  /** Best 1RM of the same exercise in the previous 30 days. */
  prevOneRmKg: number | null;
  deltaKg: number | null;
}

export interface TopLifts {
  /** Exercise with the highest estimated 1RM in the window ("bài nặng nhất"). */
  top: LiftBest | null;
  /** The next three, highest first. */
  others: LiftBest[];
  /** Weekly best 1RM of the top exercise, oldest first (null = not trained that week). */
  weekly: { week: LocalDate; oneRmKg: number | null }[];
}

export interface HeaviestSet {
  slug: string;
  loadKg: number;
  reps: number;
  date: LocalDate;
}

export interface MuscleSets {
  muscle: workout.MuscleCode;
  perWeek: number;
  /** Lower bound of the muscle's weekly target (sets/week). */
  targetMin: number;
}

export interface CardioBreakdown {
  activity: health.CardioActivity;
  count: number;
  minutes: number;
  distanceM: number;
  kcal: number | null;
  /** Most frequent energy method of these sessions. */
  method: health.SessionEnergyMethod | null;
}

export interface EnergyBreakdown {
  gym: { count: number; kcal: number | null };
  cardio: CardioBreakdown[];
  /** Sessions per energy method (weights count as 'table'). */
  methods: Record<health.SessionEnergyMethod, number>;
}

export interface ThisWeek {
  days: { date: LocalDate; workingSets: number; isToday: boolean; future: boolean }[];
  workingSets: number;
  /** Working sets of last week, Monday → the same weekday as today. */
  sameDaysLastWeek: number;
  tonnageKg: number;
  gymSessions: number;
}

export interface TrainStats {
  from: LocalDate;
  to: LocalDate;
  current: WindowTotals;
  previous: WindowTotals;
  /** Oldest first, `WINDOW_DAYS` entries ending today. */
  days: DayStat[];
  /** `CHART_WEEKS` Monday weeks ending with the current one. */
  weeks: WeekStat[];
  thisWeek: ThisWeek;
  lifts: TopLifts;
  heaviest: HeaviestSet | null;
  muscles: { most: MuscleSets | null; least: MuscleSets | null };
  /** Mean RIR of working sets that logged one (0.1). */
  avgRir: number | null;
  longestGym: { date: LocalDate; minutes: number } | null;
  missed: { count: number; last: LocalDate | null };
  energy: EnergyBreakdown;
  bonus: { known: boolean; days: number; totalKcal: number };
  /** Anything logged in the loaded data (both windows). */
  hasData: boolean;
}

export interface TrainStatsInput {
  today: LocalDate;
  timeZone: string;
  sets: readonly workout.SetLog[];
  gymSessions: readonly GymSession[];
  cardio: readonly health.CardioSession[];
  body: EnergyBody;
  /** Scheduled weights days (see {@link scheduledGymDates}). */
  scheduled?: ReadonlySet<LocalDate>;
  /** "Usual day" kcal before 14 days of history (see {@link plannedUsualFallback}). */
  usualFallbackKcal?: number | null;
  /**
   * Food bonus per day from the shared energy rows (`useEnergyRange`: watch-aware A(d), the usual day
   * and the on/off setting), so Train and Today always show the same bonus. Without it (signed out,
   * still loading) the bonus is estimated here from the logged sessions only.
   */
  bonusByDate?: ReadonlyMap<LocalDate, number>;
}

// ---------------------------------------------------------------------------------------------
// Helpers

/** Change in % against the previous window, null when there is nothing to compare (BR-4). */
export function pctChange(current: number | null, previous: number | null): number | null {
  if (current === null || previous === null || !(previous > 0)) return null;
  return Math.round(((current - previous) / previous) * 100);
}

function emptyTotals(): WindowTotals {
  return { trainingDays: 0, gymSessions: 0, cardioSessions: 0, workingSets: 0, tonnageKg: 0, gymMinutes: 0, cardioMinutes: 0, kcal: 0 };
}

const inRange = (d: LocalDate, from: LocalDate, to: LocalDate) => d >= from && d <= to;

/** Local-midnight instants of [from, to] for `workout.weeklyVolume` (device zone, like the volume screen). */
function isoRange(from: LocalDate, to: LocalDate): { fromIso: string; toIso: string } {
  const at = (d: LocalDate) => {
    const [y, m, day] = d.split('-').map(Number) as [number, number, number];
    return new Date(y, m - 1, day).toISOString();
  };
  return { fromIso: at(from), toIso: at(time.addDays(to, 1)) };
}

type DatedSet = { set: workout.SetLog; date: LocalDate };

function bestLift(sets: readonly DatedSet[], timeZone: string): { oneRmKg: number; loadKg: number; reps: number; date: LocalDate } | null {
  const best = workout.bestEstimatedOneRm(sets.map((s) => s.set));
  if (!best || best.set.reps == null) return null;
  return {
    oneRmKg: best.oneRmKg,
    loadKg: workout.setLoadKg(best.set) ?? 0,
    reps: best.set.reps,
    date: time.localDate(best.set.completedAt, timeZone),
  };
}

// ---------------------------------------------------------------------------------------------
// Main

/** Everything the Train tab shows below the recovery hero, for the 30 days ending `today`. */
export function buildTrainStats(input: TrainStatsInput): TrainStats {
  const { today, timeZone: tz, body } = input;
  const from = time.addDays(today, -(WINDOW_DAYS - 1));
  const prevTo = time.addDays(from, -1);
  const prevFrom = time.addDays(prevTo, -(WINDOW_DAYS - 1));
  const scheduled = input.scheduled ?? new Set<LocalDate>();

  // Working sets with their local date (BR-1).
  const working: DatedSet[] = [];
  for (const set of input.sets) {
    if (!workout.isWorkingSet(set)) continue;
    working.push({ set, date: time.localDate(set.completedAt, tz) });
  }

  // Per-day activity and net kcal over both windows (+ the usual-day history before them).
  const gymDates = new Set<LocalDate>();
  const cardioDates = new Set<LocalDate>();
  const kcalByDate = new Map<LocalDate, number>();
  const kcalKnown = pos(body.bmrKcal);
  const addKcal = (date: LocalDate, kcal: number | null) => {
    if (kcal !== null) kcalByDate.set(date, (kcalByDate.get(date) ?? 0) + kcal);
  };
  const gymKcal = new Map<string, number | null>();
  for (const g of input.gymSessions) {
    gymDates.add(g.date);
    const k = gymSessionKcal(g.durationMin, body);
    gymKcal.set(g.id, k);
    addKcal(g.date, k);
  }
  for (const w of working) gymDates.add(w.date);
  const cardioEnergyOf = new Map<health.CardioSession, health.SessionEnergy | null>();
  for (const c of input.cardio) {
    cardioDates.add(c.localDate);
    const e = cardioEnergy(c, body);
    cardioEnergyOf.set(c, e);
    addKcal(c.localDate, e ? e.netKcal : null);
  }

  const totals = (lo: LocalDate, hi: LocalDate): WindowTotals => {
    const t = emptyTotals();
    const days = new Set<LocalDate>();
    let kcalMissing = !kcalKnown;
    for (const g of input.gymSessions) {
      if (!inRange(g.date, lo, hi)) continue;
      t.gymSessions += 1;
      t.gymMinutes += g.durationMin;
      days.add(g.date);
      const k = gymKcal.get(g.id) ?? null;
      if (k === null) kcalMissing = true;
      else t.kcal = (t.kcal ?? 0) + k;
    }
    for (const w of working) {
      if (!inRange(w.date, lo, hi)) continue;
      t.workingSets += 1;
      t.tonnageKg += workout.setTonnageKg(w.set);
      days.add(w.date);
    }
    for (const c of input.cardio) {
      if (!inRange(c.localDate, lo, hi)) continue;
      t.cardioSessions += 1;
      t.cardioMinutes += Math.max(0, c.durationMin);
      days.add(c.localDate);
      const e = cardioEnergyOf.get(c) ?? null;
      if (e === null) kcalMissing = true;
      else t.kcal = (t.kcal ?? 0) + e.netKcal;
    }
    t.trainingDays = days.size;
    t.tonnageKg = round1(t.tonnageKg);
    t.gymMinutes = Math.round(t.gymMinutes);
    t.cardioMinutes = Math.round(t.cardioMinutes);
    // Without weight / BMR the sum would silently leave sessions out: show "–" instead.
    if (kcalMissing && (t.gymSessions > 0 || t.cardioSessions > 0)) t.kcal = null;
    if (!kcalKnown) t.kcal = null;
    return t;
  };
  const current = totals(from, today);
  const previous = totals(prevFrom, prevTo);

  // Big-day bonus (HLT-08 BR-4 → BR-6), manual source: A(d) = Σ net kcal of the day's sessions;
  // days count as data from the first logged activity on.
  const allDates = [...gymDates, ...cardioDates].sort();
  const firstActive = allDates[0] ?? null;
  const fallback = input.usualFallbackKcal ?? null;
  const shared = input.bonusByDate;
  const bonusOf = (date: LocalDate): number | null => {
    if (shared) return shared.get(date) ?? null;
    if (!kcalKnown || firstActive === null) return null;
    const history: { date: LocalDate; activeKcal: number }[] = [];
    const start = time.maxDate(firstActive, time.addDays(date, -USUAL_WINDOW));
    for (let d = start; d < date; d = time.addDays(d, 1)) history.push({ date: d, activeKcal: kcalByDate.get(d) ?? 0 });
    const usual = nutrition.usualActivityKcal({ days: history, today: date, fallbackKcal: fallback ?? 0 });
    if (usual.source === 'fallback' && fallback === null) return null;
    const active = nutrition.dayActiveKcal({
      deviceActiveKcal: null,
      manualSessions: [{ startMin: 0, endMin: 0, netKcal: kcalByDate.get(date) ?? 0 }],
      deviceSessions: [],
    });
    return nutrition.activityBonus({ activeKcal: active, usualKcal: usual.usualKcal }).bonusKcal;
  };

  const days: DayStat[] = time.datesBetween(from, today).map((date) => {
    const gym = gymDates.has(date);
    return {
      date,
      gym,
      cardio: cardioDates.has(date),
      missed: scheduled.has(date) && !gym && date < today,
      isToday: date === today,
      kcal: kcalKnown ? (kcalByDate.get(date) ?? 0) : null,
      bonusKcal: bonusOf(date),
    };
  });
  const missedDays = days.filter((d) => d.missed);
  const bonusKnown = days.some((d) => d.bonusKcal !== null);
  const bonusDays = days.filter((d) => (d.bonusKcal ?? 0) > 0);

  // Weekly buckets (Monday weeks), the current one last.
  const thisMonday = time.startOfWeek(today);
  const weeks: WeekStat[] = Array.from({ length: CHART_WEEKS }, (_, i) => {
    const week = time.addDays(thisMonday, -7 * (CHART_WEEKS - 1 - i));
    const t = totals(week, time.addDays(week, 6));
    return {
      week,
      current: week === thisMonday,
      workingSets: t.workingSets,
      tonnageKg: t.tonnageKg,
      minutes: t.gymMinutes + t.cardioMinutes,
      trainingDays: t.trainingDays,
      gymSessions: t.gymSessions,
    };
  });

  // This week, day by day (mini "sets this week" card).
  const setsOn = new Map<LocalDate, number>();
  for (const w of working) setsOn.set(w.date, (setsOn.get(w.date) ?? 0) + 1);
  const dow = time.isoWeekday(today);
  const lastMonday = time.addDays(thisMonday, -7);
  let sameDaysLastWeek = 0;
  for (let i = 0; i < dow; i++) sameDaysLastWeek += setsOn.get(time.addDays(lastMonday, i)) ?? 0;
  const currentWeek = weeks[weeks.length - 1]!;
  const thisWeek: ThisWeek = {
    days: time.weekDates(today).map((date) => ({
      date,
      workingSets: setsOn.get(date) ?? 0,
      isToday: date === today,
      future: date > today,
    })),
    workingSets: currentWeek.workingSets,
    sameDaysLastWeek,
    tonnageKg: currentWeek.tonnageKg,
    gymSessions: currentWeek.gymSessions,
  };

  // Estimated 1RM per exercise (BR-2: Epley, 1–10 reps).
  const bySlug = (lo: LocalDate, hi: LocalDate) => {
    const m = new Map<string, DatedSet[]>();
    for (const w of working) {
      if (!inRange(w.date, lo, hi)) continue;
      const list = m.get(w.set.exerciseSlug);
      if (list) list.push(w);
      else m.set(w.set.exerciseSlug, [w]);
    }
    return m;
  };
  const curBySlug = bySlug(from, today);
  const prevBySlug = bySlug(prevFrom, prevTo);
  const lifts: LiftBest[] = [];
  for (const [slug, list] of curBySlug) {
    const best = bestLift(list, tz);
    if (!best) continue;
    const prev = prevBySlug.get(slug);
    const prevBest = prev ? bestLift(prev, tz) : null;
    lifts.push({
      slug,
      ...best,
      prevOneRmKg: prevBest?.oneRmKg ?? null,
      deltaKg: prevBest ? round1(best.oneRmKg - prevBest.oneRmKg) : null,
    });
  }
  lifts.sort((a, b) => b.oneRmKg - a.oneRmKg || a.slug.localeCompare(b.slug));
  const top = lifts[0] ?? null;
  const weekly = weeks.map((w) => {
    if (!top) return { week: w.week, oneRmKg: null };
    const end = time.addDays(w.week, 6);
    const list = working.filter((s) => s.set.exerciseSlug === top.slug && inRange(s.date, w.week, end));
    return { week: w.week, oneRmKg: bestLift(list, tz)?.oneRmKg ?? null };
  });

  // Heaviest working set of the window.
  let heaviest: HeaviestSet | null = null;
  for (const w of working) {
    if (!inRange(w.date, from, today) || !w.set.reps) continue;
    const load = workout.setLoadKg(w.set);
    if (load !== null && (!heaviest || load > heaviest.loadKg)) {
      heaviest = { slug: w.set.exerciseSlug, loadKg: load, reps: w.set.reps, date: w.date };
    }
  }

  // Most / least trained muscle (stimulus-weighted effective sets per week, as the volume screen).
  const volume = workout.weeklyVolume(input.sets, isoRange(from, today));
  const perWeek = (sets: number) => round1(sets / (WINDOW_DAYS / 7));
  const trained = (Object.entries(volume.byMuscle) as [workout.MuscleCode, number][])
    .filter(([, v]) => v > 0)
    .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]));
  const muscleOf = (entry: [workout.MuscleCode, number] | undefined): MuscleSets | null =>
    entry ? { muscle: entry[0], perWeek: perWeek(entry[1]), targetMin: workout.defaultVolumeTarget(entry[0]).setsMin } : null;
  const muscles = {
    most: muscleOf(trained[0]),
    least: trained.length > 1 ? muscleOf(trained[trained.length - 1]) : null,
  };

  // Effort and session length.
  let rirSum = 0;
  let rirCount = 0;
  for (const w of working) {
    if (!inRange(w.date, from, today) || w.set.rir == null) continue;
    rirSum += w.set.rir;
    rirCount += 1;
  }
  let longestGym: { date: LocalDate; minutes: number } | null = null;
  for (const g of input.gymSessions) {
    if (!inRange(g.date, from, today)) continue;
    if (!longestGym || g.durationMin > longestGym.minutes) longestGym = { date: g.date, minutes: g.durationMin };
  }

  // Energy breakdown of the window.
  const methods: Record<health.SessionEnergyMethod, number> = { device: 0, speed: 0, hr: 0, table: 0 };
  let gymCount = 0;
  let gymSum: number | null = kcalKnown ? 0 : null;
  for (const g of input.gymSessions) {
    if (!inRange(g.date, from, today)) continue;
    gymCount += 1;
    methods.table += 1;
    const k = gymKcal.get(g.id) ?? null;
    gymSum = k === null || gymSum === null ? null : gymSum + k;
  }
  const byActivity = new Map<health.CardioActivity, CardioBreakdown & { methodCount: Map<health.SessionEnergyMethod, number> }>();
  for (const c of input.cardio) {
    if (!inRange(c.localDate, from, today)) continue;
    const e = cardioEnergyOf.get(c) ?? null;
    const cur = byActivity.get(c.activity) ?? {
      activity: c.activity,
      count: 0,
      minutes: 0,
      distanceM: 0,
      kcal: kcalKnown ? 0 : null,
      method: null,
      methodCount: new Map(),
    };
    cur.count += 1;
    cur.minutes += Math.max(0, c.durationMin);
    cur.distanceM += pos(c.distanceM) ? c.distanceM : 0;
    cur.kcal = e === null || cur.kcal === null ? null : cur.kcal + e.netKcal;
    if (e) {
      methods[e.method] += 1;
      cur.methodCount.set(e.method, (cur.methodCount.get(e.method) ?? 0) + 1);
    }
    byActivity.set(c.activity, cur);
  }
  const cardio: CardioBreakdown[] = [...byActivity.values()]
    .map(({ methodCount, ...b }) => ({
      ...b,
      minutes: Math.round(b.minutes),
      method: [...methodCount.entries()].sort((a, z) => z[1] - a[1])[0]?.[0] ?? null,
    }))
    .sort((a, b) => b.count - a.count || (b.kcal ?? 0) - (a.kcal ?? 0));

  return {
    from,
    to: today,
    current,
    previous,
    days,
    weeks,
    thisWeek,
    lifts: { top, others: lifts.slice(1, 4), weekly },
    heaviest,
    muscles,
    avgRir: rirCount ? round1(rirSum / rirCount) : null,
    longestGym,
    missed: { count: missedDays.length, last: missedDays[missedDays.length - 1]?.date ?? null },
    energy: { gym: { count: gymCount, kcal: gymSum }, cardio, methods },
    bonus: {
      known: bonusKnown,
      days: bonusDays.length,
      totalKcal: bonusDays.reduce((s, d) => s + (d.bonusKcal ?? 0), 0),
    },
    hasData: current.trainingDays + previous.trainingDays > 0,
  };
}

// ---------------------------------------------------------------------------------------------
// Heat calendar

export type CalendarCellState = 'before' | 'in' | 'future';

export interface CalendarCell {
  date: LocalDate;
  /** Day of the month. */
  day: number;
  state: CalendarCellState;
  /** The day's stats for cells inside the window. */
  stat: DayStat | null;
}

/**
 * Monday → Sunday grid around the 30-day window: whole weeks from the Monday of the first day to
 * the Sunday of today's week (5–6 rows × 7). Cells before the window or after today carry no stats.
 */
export function calendarGrid(days: readonly DayStat[], today: LocalDate): CalendarCell[] {
  const first = days[0]?.date ?? today;
  const byDate = new Map(days.map((d) => [d.date, d]));
  return time.datesBetween(time.startOfWeek(first), time.endOfWeek(today)).map((date) => ({
    date,
    day: Number(date.slice(8, 10)),
    state: date < first ? 'before' : date > today ? 'future' : 'in',
    stat: byDate.get(date) ?? null,
  }));
}

// ---------------------------------------------------------------------------------------------
// Weight trend

export interface WeightStats {
  trendKg: number;
  /** Trend now − trend 30 days ago; null when the series starts later. */
  deltaKg: number | null;
  /** Trend points of the window, oldest first. */
  points: { date: LocalDate; trendKg: number }[];
  /** Days with a weigh-in in the window. */
  weighInDays: number;
  /** kg / week over the last 4 weeks (least squares), null with too few weigh-ins. */
  rateKgPerWeek: number | null;
  targetKg: number | null;
  /** |trend − target|, null without a target. */
  leftKg: number | null;
}

/** Weight trend card / sheet: EMA trend (HLT-02) over the window, its change and the goal gap. */
export function weightStats(
  weighIns: readonly health.WeighIn[],
  today: LocalDate,
  targetKg: number | null,
): WeightStats | null {
  const trend = health.weightTrend(weighIns, { until: today });
  const last = trend[trend.length - 1];
  if (!last) return null;
  const from = time.addDays(today, -(WINDOW_DAYS - 1));
  const window = trend.filter((p) => p.date >= from && p.date <= today);
  const start = trend[0]!.date <= from ? health.trendOn(trend, from) : null;
  const target = pos(targetKg) ? targetKg : null;
  return {
    trendKg: last.trendKg,
    deltaKg: start === null ? null : round1(last.trendKg - start),
    points: window.map((p) => ({ date: p.date, trendKg: p.trendKg })),
    weighInDays: window.filter((p) => p.weightKg !== null).length,
    rateKgPerWeek: health.trendRateKgPerWeek(trend, today),
    targetKg: target,
    leftKg: target === null ? null : round1(Math.abs(last.trendKg - target)),
  };
}
