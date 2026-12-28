/**
 * Loads of the weekly report (WRK-44, board BT1c): the best set of each exercise this week against
 * the last day it was trained before the week, and the exercises logged for the first time.
 * What counts as "best" and "new" is our own rule.
 */
import { addDays, type LocalDate } from '../time/dates';
import { getExercise } from './catalog/exercises';
import { isWorkingSet, setLoadKg, type ProgressMetric } from './report';
import type { SetLog } from './types';

export type LoadMetric = Exclude<ProgressMetric, 'one_rm'>;

export interface BestSet {
  metric: LoadMetric;
  /** Kg, reps or seconds. */
  value: number;
  /** Reps of a loaded set, null for the other metrics. */
  reps: number | null;
}

export interface ExerciseLoad {
  slug: string;
  now: BestSet;
  /** Null = trained before, but never with this metric (e.g. always without weight). */
  before: BestSet | null;
  delta: number | null;
}

export interface WeekLoads {
  /** Exercises trained before the week: up first, then unchanged, down, not comparable. */
  changes: ExerciseLoad[];
  /** First time in the log, in the order they were trained. */
  fresh: { slug: string; now: BestSet }[];
}

export interface WeekLoadsInput {
  /** Monday. */
  week: LocalDate;
  /** Sets of the week and everything known before it; sets of other sessions are ignored. */
  sets: readonly SetLog[];
  /** Completed sessions with their local date. */
  sessions: readonly { id: string; date: LocalDate }[];
}

type Day = { date: LocalDate; sets: SetLog[] };

function valueOf(set: SetLog, metric: LoadMetric): number | null {
  const v = metric === 'load' ? setLoadKg(set) : metric === 'reps' ? set.reps : (set.durationSec ?? null);
  return v !== null && v > 0 ? v : null;
}

/** Heaviest set (most reps on a tie), or the most reps / the longest hold. */
function bestSet(sets: readonly SetLog[], metric: LoadMetric): BestSet | null {
  let best: BestSet | null = null;
  for (const s of sets) {
    const value = valueOf(s, metric);
    if (value === null) continue;
    const reps = metric === 'load' ? s.reps : null;
    if (!best || value > best.value || (value === best.value && (reps ?? 0) > (best.reps ?? 0))) best = { metric, value, reps };
  }
  return best;
}

const METRICS: readonly LoadMetric[] = ['load', 'reps', 'time'];

function bestOf(slug: string, sets: readonly SetLog[]): BestSet | null {
  const order: readonly LoadMetric[] = getExercise(slug)?.measure === 'time' ? ['load', 'time', 'reps'] : METRICS;
  for (const m of order) {
    const best = bestSet(sets, m);
    if (best) return best;
  }
  return null;
}

/** Working sets by exercise and local date, oldest day first. */
function daysBySlug({ sets, sessions }: Pick<WeekLoadsInput, 'sets' | 'sessions'>): Map<string, Day[]> {
  const dates = new Map(sessions.map((s) => [s.id, s.date]));
  const ordered = sets
    .flatMap((set) => {
      const date = set.sessionId ? dates.get(set.sessionId) : undefined;
      return date && isWorkingSet(set) && getExercise(set.exerciseSlug) ? [{ date, set }] : [];
    })
    .sort((a, b) => a.date.localeCompare(b.date) || a.set.completedAt.localeCompare(b.set.completedAt));
  const out = new Map<string, Day[]>();
  for (const { date, set } of ordered) {
    const days = out.get(set.exerciseSlug) ?? [];
    const last = days[days.length - 1];
    if (last?.date === date) last.sets.push(set);
    else days.push({ date, sets: [set] });
    out.set(set.exerciseSlug, days);
  }
  return out;
}

const rank = (e: ExerciseLoad): number => (e.delta === null ? 3 : e.delta > 0 ? 0 : e.delta === 0 ? 1 : 2);

export function weekLoads({ week, sets, sessions }: WeekLoadsInput): WeekLoads {
  const end = addDays(week, 6);
  const changes: ExerciseLoad[] = [];
  const fresh: WeekLoads['fresh'] = [];
  for (const [slug, days] of daysBySlug({ sets, sessions })) {
    const now = bestOf(
      slug,
      days.filter((d) => d.date >= week && d.date <= end).flatMap((d) => d.sets)
    );
    if (!now) continue;
    const earlier = days.filter((d) => d.date < week).reverse();
    if (earlier.length === 0) {
      fresh.push({ slug, now });
      continue;
    }
    let before: BestSet | null = null;
    for (const d of earlier) if ((before = bestSet(d.sets, now.metric))) break;
    changes.push({ slug, now, before, delta: before ? Math.round((now.value - before.value) * 100) / 100 : null });
  }
  changes.sort(
    (a, b) =>
      rank(a) - rank(b) ||
      METRICS.indexOf(a.now.metric) - METRICS.indexOf(b.now.metric) ||
      (b.delta ?? 0) - (a.delta ?? 0) ||
      b.now.value - a.now.value
  );
  return { changes, fresh };
}
