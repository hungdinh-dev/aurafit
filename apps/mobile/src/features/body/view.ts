/** Reading of the body reports for the screens (PRG-09): series per device, change, signals. Pure. */
import { health, time, workout } from '@aurafit/core';

import { deviceLabel, placesOf, seriesOf, type BodyScan } from './model';

export interface BodyContext {
  weighIns: readonly health.WeighIn[];
  waist: readonly { date: time.LocalDate; cm: number }[];
  sets: readonly workout.SetLog[];
}

/** A waist reading counts for a report up to this many days away (AuraFit's own rule). */
const WAIST_NEAR_DAYS = 14;
/** Strength at a date: the best sets of the four weeks before it. */
const STRENGTH_DAYS = 28;

export type ChangeKey = health.BodyNoiseKey;
/** Is a rise good news? Read together with the state sentence; waist and fat: down is good. */
export const GOOD_DIRECTION: Record<ChangeKey, -1 | 1> = {
  fatKg: -1,
  fatPct: -1,
  leanKg: 1,
  muscleKg: 1,
  visceralLevel: -1,
  waistCm: -1,
};

export function waistNear(waist: BodyContext['waist'], date: time.LocalDate): number | null {
  let best: { cm: number; days: number } | null = null;
  for (const w of waist) {
    const days = Math.abs(time.diffDays(w.date, date));
    if (days <= WAIST_NEAR_DAYS && (!best || days < best.days)) best = { cm: w.cm, days };
  }
  return best?.cm ?? null;
}

/** Best estimated 1RM per exercise from the sets of the four weeks up to `date`. */
export function strengthAt(sets: BodyContext['sets'], date: time.LocalDate): Map<string, number> {
  const from = time.addDays(date, -STRENGTH_DAYS + 1);
  const best = new Map<string, number>();
  for (const s of sets) {
    const day = s.completedAt.slice(0, 10);
    if (s.isWarmup || day < from || day > date || !s.loadKg || !s.reps) continue;
    const rm = workout.estimateOneRm(s.loadKg, s.reps);
    if (rm !== null && rm > (best.get(s.exerciseSlug) ?? 0)) best.set(s.exerciseSlug, rm);
  }
  return best;
}

/** Weigh-ins this many days around a report are averaged, at least two of them (AuraFit's own rule). */
const WEIGHT_NEAR_DAYS = 7;
const WEIGHT_MIN = 2;

/**
 * Average weight around a date. Not the smoothed trend: with few weigh-ins it lags so far behind
 * that a real loss between two reports reads as standing still.
 */
export function weightAround(weighIns: BodyContext['weighIns'], date: time.LocalDate): number | null {
  const near = weighIns.filter((w) => Math.abs(time.diffDays(w.date, date)) <= WEIGHT_NEAR_DAYS);
  return near.length >= WEIGHT_MIN ? near.reduce((s, w) => s + w.weightKg, 0) / near.length : null;
}

export const valueOf = (s: BodyScan, key: ChangeKey, waist: BodyContext['waist']): number | null =>
  key === 'waistCm' ? waistNear(waist, s.date) : key === 'visceralLevel' ? s.more.visceralLevel : s.main[key];

export interface Comparison {
  a: BodyScan;
  b: BodyScan;
  days: number;
  sameDevice: boolean;
  /** One device model can stand in two gyms: a warning, never a change to the numbers or their limits. */
  places: ReturnType<typeof placesOf>;
  changes: Record<ChangeKey, health.BodyChange | null>;
  /** Null when a sheet lacks fat mass or skeletal muscle: half a reading is not a conclusion. */
  state: health.BodyState | null;
  confidence: ReturnType<typeof health.bodyConfidence>;
  signals: health.BodySignals;
  /** Change of the average weight, kg a week; null without enough weigh-ins. */
  weightPerWeek: number | null;
  /** The two sheets were taken in different conditions (meal, training, creatine). */
  conditionsDiffer: boolean;
}

/** `a` is the earlier report. */
export function compareScans(a: BodyScan, b: BodyScan, ctx: BodyContext): Comparison {
  const days = time.diffDays(a.date, b.date);
  const change = (key: ChangeKey) => health.bodyChange(key, valueOf(a, key, ctx.waist), valueOf(b, key, ctx.waist));
  const changes = {
    fatKg: change('fatKg'),
    fatPct: change('fatPct'),
    leanKg: change('leanKg'),
    muscleKg: change('muscleKg'),
    visceralLevel: change('visceralLevel'),
    waistCm: change('waistCm'),
  };
  const from = weightAround(ctx.weighIns, a.date);
  const to = weightAround(ctx.weighIns, b.date);
  const signals: health.BodySignals = {
    weight: health.weightDirection(from, to, days),
    waist: changes.waistCm?.direction ?? null,
    strength: days >= STRENGTH_DAYS ? health.strengthDirection(strengthAt(ctx.sets, a.date), strengthAt(ctx.sets, b.date)) : null,
  };
  const state = changes.fatKg && changes.muscleKg ? health.bodyState(changes.fatKg.direction, changes.muscleKg.direction) : null;
  const ca = a.conditions;
  const cb = b.conditions;
  const differ = <T>(x: T | null, y: T | null) => x !== null && y !== null && x !== y;
  return {
    a,
    b,
    days,
    sameDevice: seriesOf(a) === seriesOf(b),
    places: placesOf(a, b),
    changes,
    state,
    confidence: state ? health.bodyConfidence(state, signals) : 'none',
    signals,
    weightPerWeek: signals.weight === null ? null : ((to! - from!) * 7) / days,
    conditionsDiffer: differ(ca.meal, cb.meal) || differ(ca.training, cb.training) || differ(ca.creatine, cb.creatine),
  };
}

export type Base = 'first' | 'last';

export interface BodyView {
  /** Devices used, the one of the newest report first. */
  devices: { key: string; label: string }[];
  device: string;
  /** Reports of the chosen device, oldest first. */
  scans: BodyScan[];
  now: BodyScan;
  comparison: Comparison | null;
  /** One report on a new device: the signals that need no device, since the very first report. */
  sinceFirst: Comparison | null;
}

/** `scans` oldest first; null without any. */
export function bodyView(scans: readonly BodyScan[], device: string | null, base: Base, ctx: BodyContext): BodyView | null {
  if (scans.length === 0) return null;
  const devices: BodyView['devices'] = [];
  for (const s of [...scans].reverse()) {
    const key = seriesOf(s);
    if (!devices.some((d) => d.key === key)) devices.push({ key, label: deviceLabel(s) });
  }
  const active = devices.find((d) => d.key === device)?.key ?? devices[0]!.key;
  const own = scans.filter((s) => seriesOf(s) === active);
  const now = own[own.length - 1]!;
  const ref = own.length > 1 ? (base === 'first' ? own[0]! : own[own.length - 2]!) : null;
  const older = own.length === 1 && scans[0]!.date < now.date ? scans[0]! : null;
  return {
    devices,
    device: active,
    scans: own,
    now,
    comparison: ref ? compareScans(ref, now, ctx) : null,
    sinceFirst: older ? compareScans(older, now, ctx) : null,
  };
}

// ---------------------------------------------------------------------------------------------
// Chart: fat and muscle on the same kg scale, so a kilogram looks the same in both panels.

export interface PanelPoint {
  id: string;
  x: number;
  y: number;
  value: number;
}
export interface Panel {
  key: 'fatKg' | 'muscleKg';
  points: PanelPoint[];
  /** Lines of the other devices, drawn faded. */
  faded: PanelPoint[][];
  ticks: { value: number; y: number }[];
  /** Grey band: the noise of the device around the report compared with. */
  band: { x: number; y: number; height: number } | null;
}
export const PLOT = { height: 112, left: 30, right: 14, top: 8, bottom: 8 } as const;

export function bodyChart(input: {
  scans: readonly BodyScan[];
  device: string;
  /** The report the band is centred on. */
  baseId: string;
  width: number;
}): { panels: Panel[]; xs: { id: string; date: time.LocalDate; x: number }[] } {
  const { scans, device, baseId, width } = input;
  const first = scans[0]!.date;
  const span = Math.max(1, time.diffDays(first, scans[scans.length - 1]!.date));
  const x = (date: time.LocalDate) =>
    PLOT.left + (scans.length === 1 ? 0.5 : time.diffDays(first, date) / span) * (width - PLOT.left - PLOT.right);
  const inner = PLOT.height - PLOT.top - PLOT.bottom;
  const base = scans.find((s) => s.id === baseId);
  const keys = ['fatKg', 'muscleKg'] as const;
  const bounds = keys.map((key) => {
    const values = scans.flatMap((s) => (s.main[key] === null ? [] : [s.main[key]]));
    const b = base?.main[key] ?? null;
    if (b !== null) values.push(b - health.BODY_NOISE[key], b + health.BODY_NOISE[key]);
    return values.length > 0 ? { lo: Math.min(...values), hi: Math.max(...values) } : null;
  });
  const range = Math.max(4, ...bounds.map((b) => (b ? b.hi - b.lo : 0)));
  const step = range <= 6 ? 2 : range <= 14 ? 5 : 10;

  const panels = keys.flatMap((key, i): Panel[] => {
    const b = bounds[i];
    if (!b) return [];
    const lo = (b.lo + b.hi) / 2 - range / 2;
    const y = (v: number) => PLOT.top + inner - ((v - lo) / range) * inner;
    const line = (list: readonly BodyScan[]) =>
      list.flatMap((s) => (s.main[key] === null ? [] : [{ id: s.id, x: x(s.date), y: y(s.main[key]), value: s.main[key] }]));
    const ticks: Panel['ticks'] = [];
    for (let v = Math.ceil(lo / step) * step; v <= lo + range + 1e-9; v += step) ticks.push({ value: v, y: y(v) });
    const centre = base?.main[key] ?? null;
    const noise = health.BODY_NOISE[key];
    const others = [...new Set(scans.map(seriesOf))].filter((k) => k !== device);
    return [
      {
        key,
        points: line(scans.filter((s) => seriesOf(s) === device)),
        faded: others.map((k) => line(scans.filter((s) => seriesOf(s) === k))),
        ticks,
        band: centre === null || !base ? null : { x: x(base.date), y: y(centre + noise), height: y(centre - noise) - y(centre + noise) },
      },
    ];
  });
  return { panels, xs: scans.map((s) => ({ id: s.id, date: s.date, x: x(s.date) })) };
}

// ---------------------------------------------------------------------------------------------
// Signals behind the state sentence

export type SignalKey = 'fat' | 'muscle' | 'weight' | 'waist' | 'strength';
export interface Signal {
  key: SignalKey;
  direction: health.Direction | null;
  /** Points the same way as the state of the body. */
  agrees: boolean;
}

export function signalsOf(c: Comparison, withDevice = true): Signal[] {
  const fat = c.changes.fatKg?.direction ?? null;
  const muscle = c.changes.muscleKg?.direction ?? null;
  const { weight, waist, strength } = c.signals;
  // Without the device there is nothing to agree with: a known signal is just listed as known.
  const like = (d: health.Direction | null, target: health.Direction | null) => (withDevice ? !!target && d === target : d !== null);
  const strong = !withDevice
    ? strength !== null
    : muscle
      ? strength === muscle
      : c.state === 'fat_down_muscle_kept' && strength !== null && strength >= 0;
  const out: Signal[] = [];
  if (withDevice) out.push({ key: 'fat', direction: fat, agrees: !!fat });
  if (withDevice && muscle) out.push({ key: 'muscle', direction: muscle, agrees: true });
  out.push(
    { key: 'weight', direction: weight, agrees: like(weight, fat) },
    { key: 'waist', direction: waist, agrees: like(waist, fat) },
    { key: 'strength', direction: strength, agrees: strong },
  );
  return out;
}
