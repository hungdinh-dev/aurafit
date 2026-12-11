/**
 * Cardio sessions & heart rate (Cardio & nhịp tim report). Stored as `health_samples` rows:
 *   type 'cardio_session', unit 'min', value = duration in minutes, start_at / end_at,
 *   metadata { activity, distance_m, avg_hr, max_hr, kcal, rpe, note }
 *   type 'resting_hr' / 'heart_rate', unit 'bpm'.
 *
 * Formulas:
 * - HRmax: Tanaka, Monahan & Seals 2001 – 208 − 0.7 × age (user override wins).
 * - Zones by %HRmax: Z1 50–60 · Z2 60–70 · Z3 70–80 · Z4 80–90 · Z5 90–100 %.
 * - Energy when the user enters no kcal: MET × kg × hours. MET values from the Compendium of
 *   Physical Activities (Ainsworth 2011); walking / running use the ACSM metabolic equations
 *   when a distance gives the speed, cycling the Compendium speed bands.
 * - WHO 2020 guideline: ≥ 150 min/week moderate activity, vigorous minutes count double
 *   ("moderate-equivalent"). A session is vigorous at zone ≥ 4, RPE ≥ 7 or ≥ 6 MET.
 * Pure functions, no I/O.
 */
import {
  addDays,
  compareDates,
  datesBetween,
  diffDays,
  makeLocalDate,
  maxDate,
  minDate,
  monthRange,
  startOfWeek,
  type DateRange,
  type LocalDate,
} from '../time';
import { pickSource, type HealthSource } from './samples';

// ---------------------------------------------------------------------------------------------
// Activities & MET

export const CARDIO_ACTIVITIES = [
  'run',
  'walk',
  'cycle',
  'swim',
  'row',
  'elliptical',
  'jump_rope',
  'hiit',
  'stairs',
  'other',
] as const;
export type CardioActivity = (typeof CARDIO_ACTIVITIES)[number];

export function isCardioActivity(value: unknown): value is CardioActivity {
  return typeof value === 'string' && (CARDIO_ACTIVITIES as readonly string[]).includes(value);
}

/** Typical MET per activity (Compendium 2011 codes in comments) – used when the speed is unknown. */
export const CARDIO_MET: Readonly<Record<CardioActivity, number>> = {
  run: 9.8, // 12050 running 6 mph (9.7 km/h)
  walk: 3.5, // 17190 walking 2.8–3.2 mph, level, moderate pace
  cycle: 7.5, // 01015 bicycling, general
  swim: 6.0, // 18310 swimming, leisurely, general
  row: 7.0, // 02071 rowing, stationary, moderate effort
  elliptical: 5.0, // 02048 elliptical trainer, moderate effort
  jump_rope: 11.8, // 15552 rope jumping, moderate pace, 100–120 skips/min
  hiit: 8.0, // 02040 circuit training, vigorous, minimal rest
  stairs: 8.8, // 17133 stair climbing, fast pace
  other: 5.0,
};

/** Cycling MET by speed (Compendium 01010–01060), upper bound in km/h → MET. */
const CYCLING_SPEED_MET: readonly (readonly [number, number])[] = [
  [16, 4.0],
  [19.3, 6.8],
  [22.5, 8.0],
  [25.7, 10.0],
  [30.6, 12.0],
  [Infinity, 15.8],
];

const round1 = (x: number): number => Math.round(x * 10) / 10;

/**
 * MET of a session. With a speed (km/h): ACSM walking (3–7.5 km/h, VO₂ = 0.1·v + 3.5) and
 * running (6.5–25 km/h, VO₂ = 0.2·v + 3.5) equations, v in m/min, 1 MET = 3.5 ml/kg/min;
 * cycling by Compendium speed band. Otherwise the activity's table value.
 */
export function estimateMet(activity: CardioActivity, speedKmh?: number | null): number {
  const v = speedKmh != null && Number.isFinite(speedKmh) && speedKmh > 0 ? speedKmh : null;
  if (v !== null) {
    const mPerMin = (v * 1000) / 60;
    if (activity === 'walk' && v >= 3 && v <= 7.5) return round1((0.1 * mPerMin + 3.5) / 3.5);
    if (activity === 'run' && v >= 6.5 && v <= 25) return round1((0.2 * mPerMin + 3.5) / 3.5);
    if (activity === 'cycle' && v <= 60) return CYCLING_SPEED_MET.find(([max]) => v < max)![1];
  }
  return CARDIO_MET[activity];
}

/** kcal = MET × body weight (kg) × hours, rounded. `null` without a usable weight. */
export function estimateCardioKcal(input: { met: number; weightKg: number | null | undefined; durationMin: number }): number | null {
  const { met, weightKg, durationMin } = input;
  if (weightKg == null || !Number.isFinite(weightKg) || weightKg <= 0) return null;
  if (!Number.isFinite(durationMin) || durationMin <= 0 || !Number.isFinite(met) || met <= 0) return 0;
  return Math.round(met * weightKg * (durationMin / 60));
}

// ---------------------------------------------------------------------------------------------
// Pace & speed

/** Minutes per km, `null` without a positive distance. */
export function paceMinPerKm(durationMin: number, distanceM: number | null | undefined): number | null {
  if (distanceM == null || !(distanceM > 0) || !(durationMin > 0)) return null;
  return durationMin / (distanceM / 1000);
}

/** km/h, `null` without a positive distance. */
export function speedKmh(durationMin: number, distanceM: number | null | undefined): number | null {
  if (distanceM == null || !(distanceM > 0) || !(durationMin > 0)) return null;
  return distanceM / 1000 / (durationMin / 60);
}

/** 5.75 min/km → { min: 5, sec: 45 } (rounded to the second, 59.6 s carries over). */
export function splitPace(minPerKm: number): { min: number; sec: number } {
  const total = Math.round(Math.max(0, minPerKm) * 60);
  return { min: Math.floor(total / 60), sec: total % 60 };
}

/** Cycling reads as speed (km/h), everything else as pace (min/km). */
export function paceDisplay(activity: CardioActivity): 'pace' | 'speed' {
  return activity === 'cycle' ? 'speed' : 'pace';
}

// ---------------------------------------------------------------------------------------------
// HRmax & zones

/** Age used when the profile has no birth date. */
export const DEFAULT_HR_AGE = 30;
/** Accepted HRmax override (bpm). */
export const HR_MAX_LIMITS = { min: 100, max: 230 } as const;

/** Tanaka 2001: 208 − 0.7 × age, rounded. Throws `RangeError` outside 10–100 years. */
export function tanakaHrMax(age: number): number {
  if (!Number.isFinite(age) || age < 10 || age > 100) throw new RangeError(`invalid_age:${age}`);
  return Math.round(208 - 0.7 * age);
}

export interface HrMaxResolution {
  bpm: number;
  /** override = user value · age = Tanaka from the profile age · default = Tanaka at 30. */
  source: 'override' | 'age' | 'default';
  /** Age used for the estimate (null for an override). */
  age: number | null;
}

/** Override (100–230 bpm) → Tanaka from the age (10–100) → Tanaka at `DEFAULT_HR_AGE`. */
export function resolveHrMax(input: { age?: number | null; overrideBpm?: number | null }): HrMaxResolution {
  const o = input.overrideBpm;
  if (o != null && Number.isFinite(o) && o >= HR_MAX_LIMITS.min && o <= HR_MAX_LIMITS.max) {
    return { bpm: Math.round(o), source: 'override', age: null };
  }
  const a = input.age;
  if (a != null && Number.isFinite(a) && a >= 10 && a <= 100) return { bpm: tanakaHrMax(a), source: 'age', age: a };
  return { bpm: tanakaHrMax(DEFAULT_HR_AGE), source: 'default', age: DEFAULT_HR_AGE };
}

export const HR_ZONES = [1, 2, 3, 4, 5] as const;
export type HrZone = (typeof HR_ZONES)[number];
/** 0 = below zone 1 (< 50 % HRmax). */
export type HrZoneOrBelow = 0 | HrZone;

/** Lower bound of each zone as a fraction of HRmax (zone 5 ends at 100 %). */
export const HR_ZONE_FLOOR: Readonly<Record<HrZone, number>> = { 1: 0.5, 2: 0.6, 3: 0.7, 4: 0.8, 5: 0.9 };

export interface HrZoneRange {
  zone: HrZone;
  minBpm: number;
  /** Inclusive; zone 5 ends at HRmax. */
  maxBpm: number;
}

/** bpm ranges of the five zones for an HRmax (lower bound rounded, ranges do not overlap). */
export function hrZoneRanges(hrMax: number): HrZoneRange[] {
  return HR_ZONES.map((zone) => {
    const minBpm = Math.round(HR_ZONE_FLOOR[zone] * hrMax);
    const maxBpm = zone === 5 ? Math.round(hrMax) : Math.round(HR_ZONE_FLOOR[(zone + 1) as HrZone] * hrMax) - 1;
    return { zone, minBpm, maxBpm };
  });
}

/** Zone of a heart rate; 0 below zone 1, 5 at or above 90 % (also above HRmax). */
export function hrZoneFor(bpm: number, hrMax: number): HrZoneOrBelow {
  if (!Number.isFinite(bpm) || !Number.isFinite(hrMax) || hrMax <= 0) return 0;
  let zone: HrZoneOrBelow = 0;
  for (const r of hrZoneRanges(hrMax)) if (bpm >= r.minBpm) zone = r.zone;
  return zone;
}

// ---------------------------------------------------------------------------------------------
// Sessions

export interface CardioSession {
  id?: string;
  localDate: LocalDate;
  /** UTC ISO start. */
  startAt?: string | null;
  durationMin: number;
  activity: CardioActivity;
  distanceM?: number | null;
  avgHr?: number | null;
  maxHr?: number | null;
  /** kcal entered by the user (or a device); `null` → estimated from MET. */
  kcal?: number | null;
  /** 1–10 (WHO / Borg CR10 style). */
  rpe?: number | null;
  note?: string | null;
  source?: HealthSource;
}

/** `health_samples.metadata` of a cardio session (snake_case like the column docs). */
export interface CardioMetadata {
  activity: CardioActivity;
  distance_m: number | null;
  avg_hr: number | null;
  max_hr: number | null;
  kcal: number | null;
  rpe: number | null;
  note: string | null;
}

const numOrNull = (v: unknown, min: number, max: number): number | null => {
  const n = typeof v === 'number' ? v : typeof v === 'string' && v.trim() !== '' ? Number(v) : Number.NaN;
  return Number.isFinite(n) && n >= min && n <= max ? n : null;
};

/** Reads stored metadata defensively: unknown activity → 'other', invalid numbers → null. */
export function parseCardioMetadata(metadata: unknown): CardioMetadata {
  const m = typeof metadata === 'object' && metadata !== null && !Array.isArray(metadata) ? (metadata as Record<string, unknown>) : {};
  const note = typeof m['note'] === 'string' && m['note'].trim() !== '' ? m['note'] : null;
  return {
    activity: isCardioActivity(m['activity']) ? m['activity'] : 'other',
    distance_m: numOrNull(m['distance_m'], 0.01, 1_000_000),
    avg_hr: numOrNull(m['avg_hr'], 20, 260),
    max_hr: numOrNull(m['max_hr'], 20, 260),
    kcal: numOrNull(m['kcal'], 0, 20_000),
    rpe: numOrNull(m['rpe'], 1, 10),
    note,
  };
}

/** Metadata object to store (null / empty fields left out). */
export function cardioMetadata(input: {
  activity: CardioActivity;
  distanceM?: number | null;
  avgHr?: number | null;
  maxHr?: number | null;
  kcal?: number | null;
  rpe?: number | null;
  note?: string | null;
}): Record<string, string | number> {
  const out: Record<string, string | number> = { activity: input.activity };
  if (input.distanceM != null) out['distance_m'] = Math.round(input.distanceM);
  if (input.avgHr != null) out['avg_hr'] = Math.round(input.avgHr);
  if (input.maxHr != null) out['max_hr'] = Math.round(input.maxHr);
  if (input.kcal != null) out['kcal'] = Math.round(input.kcal);
  if (input.rpe != null) out['rpe'] = Math.round(input.rpe);
  const note = input.note?.trim();
  if (note) out['note'] = note;
  return out;
}

/** A `health_samples` cardio row → session. */
export function cardioSessionFromSample(row: {
  id?: string;
  local_date: LocalDate;
  start_at?: string | null;
  value: number | string;
  metadata: unknown;
  source?: HealthSource;
}): CardioSession {
  const m = parseCardioMetadata(row.metadata);
  const duration = Number(row.value);
  return {
    id: row.id,
    localDate: row.local_date,
    startAt: row.start_at ?? null,
    durationMin: Number.isFinite(duration) && duration > 0 ? duration : 0,
    activity: m.activity,
    distanceM: m.distance_m,
    avgHr: m.avg_hr,
    maxHr: m.max_hr,
    kcal: m.kcal,
    rpe: m.rpe,
    note: m.note,
    source: row.source,
  };
}

export type CardioIntensity = 'light' | 'moderate' | 'vigorous';
/** WHO absolute intensity: moderate 3–< 6 MET, vigorous ≥ 6 MET. */
export const MODERATE_MET = 3;
export const VIGOROUS_MET = 6;
/** WHO relative intensity on a 0–10 scale: moderate 5–6, vigorous 7–8. */
export const MODERATE_RPE = 5;
export const VIGOROUS_RPE = 7;
/** WHO 2020: at least 150 min of moderate activity per week (vigorous counts double). */
export const WHO_WEEKLY_TARGET_MIN = 150;

export interface CardioContext {
  hrMax: number;
  /** Latest body weight for the kcal estimate. */
  weightKg?: number | null;
}

/** MET of a session (speed from distance when known). */
export function sessionMet(s: Pick<CardioSession, 'activity' | 'durationMin' | 'distanceM'>): number {
  return estimateMet(s.activity, speedKmh(s.durationMin, s.distanceM));
}

/** Zone of the session's average heart rate, `null` without one. */
export function sessionZone(s: Pick<CardioSession, 'avgHr'>, hrMax: number): HrZoneOrBelow | null {
  return s.avgHr != null && s.avgHr > 0 ? hrZoneFor(s.avgHr, hrMax) : null;
}

/**
 * Vigorous when any signal says so (zone ≥ 4, RPE ≥ 7, ≥ 6 MET); light only when every
 * available signal is light (< 3 MET, zone < 2, RPE < 5); otherwise moderate.
 */
export function sessionIntensity(
  s: Pick<CardioSession, 'activity' | 'durationMin' | 'distanceM' | 'avgHr' | 'rpe'>,
  hrMax: number,
): CardioIntensity {
  const zone = sessionZone(s, hrMax);
  const met = sessionMet(s);
  const rpe = s.rpe ?? null;
  if ((zone !== null && zone >= 4) || (rpe !== null && rpe >= VIGOROUS_RPE) || met >= VIGOROUS_MET) return 'vigorous';
  if (met < MODERATE_MET && (zone === null || zone < 2) && (rpe === null || rpe < MODERATE_RPE)) return 'light';
  return 'moderate';
}

/** Moderate-equivalent minutes: vigorous × 2, moderate × 1, light × 0. */
export function moderateEquivalentMinutes(
  s: Pick<CardioSession, 'activity' | 'durationMin' | 'distanceM' | 'avgHr' | 'rpe'>,
  hrMax: number,
): number {
  const i = sessionIntensity(s, hrMax);
  const d = Math.max(0, s.durationMin);
  return i === 'vigorous' ? d * 2 : i === 'moderate' ? d : 0;
}

/** kcal of a session: the entered value, else the MET estimate (`null` without weight). */
export function sessionKcal(
  s: Pick<CardioSession, 'activity' | 'durationMin' | 'distanceM' | 'kcal'>,
  weightKg: number | null | undefined,
): { kcal: number; estimated: boolean } | null {
  if (s.kcal != null && Number.isFinite(s.kcal)) return { kcal: Math.round(s.kcal), estimated: false };
  const est = estimateCardioKcal({ met: sessionMet(s), weightKg, durationMin: s.durationMin });
  return est === null ? null : { kcal: est, estimated: true };
}

// ---------------------------------------------------------------------------------------------
// Totals & buckets

export interface CardioTotals {
  sessions: number;
  minutes: number;
  distanceM: number;
  /** Entered + estimated kcal. */
  kcal: number;
  /** True when at least one session's kcal is an estimate. */
  kcalEstimated: boolean;
  /** Sessions without entered kcal and no weight to estimate it. */
  kcalMissing: number;
  lightMin: number;
  moderateMin: number;
  vigorousMin: number;
  moderateEqMin: number;
  /** Minutes per zone (each session counts in the zone of its average HR). */
  zoneMin: Record<HrZone, number>;
  /** Minutes of sessions whose average HR is below zone 1. */
  belowZoneMin: number;
  /** Minutes of sessions without heart rate. */
  noHrMin: number;
}

const emptyZones = (): Record<HrZone, number> => ({ 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 });

export function summarizeCardio(sessions: readonly CardioSession[], ctx: CardioContext): CardioTotals {
  const t: CardioTotals = {
    sessions: 0,
    minutes: 0,
    distanceM: 0,
    kcal: 0,
    kcalEstimated: false,
    kcalMissing: 0,
    lightMin: 0,
    moderateMin: 0,
    vigorousMin: 0,
    moderateEqMin: 0,
    zoneMin: emptyZones(),
    belowZoneMin: 0,
    noHrMin: 0,
  };
  for (const s of sessions) {
    const d = Math.max(0, s.durationMin);
    t.sessions += 1;
    t.minutes += d;
    t.distanceM += s.distanceM != null && s.distanceM > 0 ? s.distanceM : 0;
    const k = sessionKcal(s, ctx.weightKg);
    if (k === null) t.kcalMissing += 1;
    else {
      t.kcal += k.kcal;
      if (k.estimated) t.kcalEstimated = true;
    }
    const intensity = sessionIntensity(s, ctx.hrMax);
    if (intensity === 'vigorous') t.vigorousMin += d;
    else if (intensity === 'moderate') t.moderateMin += d;
    else t.lightMin += d;
    const zone = sessionZone(s, ctx.hrMax);
    if (zone === null) t.noHrMin += d;
    else if (zone === 0) t.belowZoneMin += d;
    else t.zoneMin[zone] += d;
  }
  t.moderateEqMin = t.moderateMin + 2 * t.vigorousMin;
  return t;
}

export type CardioBucketSize = 'day' | 'week' | 'month';

export interface CardioBucket {
  /** First date of the bucket (clipped to the range). */
  start: LocalDate;
  /** Last date of the bucket (clipped to the range). */
  end: LocalDate;
  sessions: number;
  minutes: number;
  distanceM: number;
  kcal: number;
  moderateEqMin: number;
}

function bucketStarts(range: DateRange, size: CardioBucketSize): { start: LocalDate; end: LocalDate }[] {
  if (compareDates(range.end, range.start) < 0) return [];
  if (size === 'day') return datesBetween(range.start, range.end).map((d) => ({ start: d, end: d }));
  const out: { start: LocalDate; end: LocalDate }[] = [];
  let cursor = range.start;
  while (compareDates(cursor, range.end) <= 0) {
    const natural = size === 'week' ? startOfWeek(cursor) : monthRange(cursor).start;
    const naturalEnd = size === 'week' ? addDays(natural, 6) : monthRange(cursor).end;
    const start = maxDate(natural, range.start);
    const end = minDate(naturalEnd, range.end);
    out.push({ start, end });
    cursor = addDays(naturalEnd, 1);
  }
  return out;
}

/**
 * Totals per day / week (Monday-first) / calendar month over `range` (inclusive). Every
 * bucket is returned, empty ones as zeros; edge buckets are clipped to the range.
 */
export function aggregateCardio(
  sessions: readonly CardioSession[],
  range: DateRange,
  size: CardioBucketSize,
  ctx: CardioContext,
): CardioBucket[] {
  const buckets = bucketStarts(range, size);
  return buckets.map(({ start, end }) => {
    const inBucket = sessions.filter((s) => compareDates(s.localDate, start) >= 0 && compareDates(s.localDate, end) <= 0);
    const t = summarizeCardio(inBucket, ctx);
    return {
      start,
      end,
      sessions: t.sessions,
      minutes: t.minutes,
      distanceM: t.distanceM,
      kcal: t.kcal,
      moderateEqMin: t.moderateEqMin,
    };
  });
}

/** Sessions whose `localDate` lies in the range, newest first (start time breaks ties). */
export function sessionsInRange(sessions: readonly CardioSession[], range: DateRange): CardioSession[] {
  return sessions
    .filter((s) => compareDates(s.localDate, range.start) >= 0 && compareDates(s.localDate, range.end) <= 0)
    .sort((a, b) => compareDates(b.localDate, a.localDate) || (b.startAt ?? '').localeCompare(a.startAt ?? ''));
}

// ---------------------------------------------------------------------------------------------
// Report periods

export type CardioPeriodKind = 'week' | 'month' | 'threeMonths';

export interface CardioPeriod extends DateRange {
  kind: CardioPeriodKind;
  /** Bar granularity for the chart. */
  bucket: CardioBucketSize;
}

function monthStart(date: LocalDate, deltaMonths: number): LocalDate {
  const [y, m] = date.split('-').map(Number) as [number, number];
  const index = y * 12 + (m - 1) + deltaMonths;
  return makeLocalDate(Math.floor(index / 12), (index % 12) + 1, 1);
}

/**
 * The period containing `anchor`: week = Monday–Sunday, month = calendar month,
 * threeMonths = the anchor's month and the two before it.
 */
export function cardioPeriod(kind: CardioPeriodKind, anchor: LocalDate): CardioPeriod {
  if (kind === 'week') {
    const start = startOfWeek(anchor);
    return { kind, start, end: addDays(start, 6), bucket: 'day' };
  }
  if (kind === 'month') return { kind, ...monthRange(anchor), bucket: 'day' };
  return { kind, start: monthStart(anchor, -2), end: monthRange(anchor).end, bucket: 'week' };
}

/** The period `delta` steps before (< 0) or after (> 0). */
export function shiftCardioPeriod(period: CardioPeriod, delta: number): CardioPeriod {
  if (period.kind === 'week') return cardioPeriod('week', addDays(period.start, 7 * delta));
  if (period.kind === 'month') return cardioPeriod('month', monthStart(period.start, delta));
  return cardioPeriod('threeMonths', monthStart(period.end, 3 * delta));
}

/** Days of the period up to and including `today` (0 for a future period). */
export function elapsedDays(period: DateRange, today: LocalDate): number {
  if (compareDates(today, period.start) < 0) return 0;
  return diffDays(period.start, minDate(today, period.end)) + 1;
}

export interface WhoProgress {
  /** week: minutes this week · weeklyAverage: average per elapsed week (month / 3 months). */
  mode: 'week' | 'weeklyAverage';
  /** Moderate-equivalent minutes (week) or the weekly average. */
  value: number;
  target: number;
  /** value / target (not clamped). */
  ratio: number;
  met: boolean;
}

/**
 * Progress towards the WHO 150 min/week. A week compares its own total; longer periods use
 * the average per week over the elapsed days (at least one week, so day 2 of a month is not
 * extrapolated ×3.5).
 */
export function whoProgress(period: CardioPeriod, moderateEqMin: number, today: LocalDate): WhoProgress {
  const target = WHO_WEEKLY_TARGET_MIN;
  if (period.kind === 'week') {
    const value = Math.round(moderateEqMin);
    return { mode: 'week', value, target, ratio: value / target, met: value >= target };
  }
  const weeks = Math.max(7, elapsedDays(period, today)) / 7;
  const value = Math.round(moderateEqMin / weeks);
  return { mode: 'weeklyAverage', value, target, ratio: value / target, met: value >= target };
}

// ---------------------------------------------------------------------------------------------
// Resting heart rate

export interface HrSampleLike {
  local_date: LocalDate;
  value: number | string;
  source?: HealthSource;
}

export interface DailyHr {
  date: LocalDate;
  bpm: number;
}

/** Plausible resting / spot heart rate. */
const HR_MIN = 20;
const HR_MAX = 250;

/** One value per date: preferred source (device > manual), mean, rounded; oldest first. */
export function dailyHeartRate(samples: readonly HrSampleLike[]): DailyHr[] {
  const byDate = new Map<LocalDate, { value: number; source: HealthSource }[]>();
  for (const s of samples) {
    const v = Number(s.value);
    if (!Number.isFinite(v) || v < HR_MIN || v > HR_MAX) continue;
    const list = byDate.get(s.local_date) ?? [];
    list.push({ value: v, source: s.source ?? 'manual' });
    byDate.set(s.local_date, list);
  }
  return [...byDate.entries()]
    .sort(([a], [b]) => compareDates(a, b))
    .map(([date, list]) => {
      const source = pickSource('resting_hr', list);
      const chosen = list.filter((x) => x.source === source);
      return { date, bpm: Math.round(chosen.reduce((a, x) => a + x.value, 0) / chosen.length) };
    });
}

export interface RestingHrStats {
  /** Mean of the daily values in the period (1 decimal). */
  avg: number | null;
  /** Last measured day in the period. */
  latest: DailyHr | null;
  /** Mean of the previous period. */
  previousAvg: number | null;
  /** avg − previousAvg (1 decimal); negative = lower resting HR. */
  change: number | null;
  /** Days with a value in the period. */
  days: number;
}

const inRange = (date: LocalDate, r: DateRange) => compareDates(date, r.start) >= 0 && compareDates(date, r.end) <= 0;
const mean1 = (xs: readonly number[]): number | null =>
  xs.length === 0 ? null : round1(xs.reduce((a, b) => a + b, 0) / xs.length);

/** Average, latest value and change vs the previous period. */
export function restingHrStats(samples: readonly HrSampleLike[], current: DateRange, previous: DateRange): RestingHrStats {
  const daily = dailyHeartRate(samples);
  const cur = daily.filter((d) => inRange(d.date, current));
  const prev = daily.filter((d) => inRange(d.date, previous));
  const avg = mean1(cur.map((d) => d.bpm));
  const previousAvg = mean1(prev.map((d) => d.bpm));
  return {
    avg,
    latest: cur.at(-1) ?? null,
    previousAvg,
    change: avg !== null && previousAvg !== null ? round1(avg - previousAvg) : null,
    days: cur.length,
  };
}

export interface HrTrendPoint {
  date: LocalDate;
  /** Value measured that day, `null` on days without one. */
  bpm: number | null;
  /** Trailing mean of the measured days within `window` days (1 decimal). */
  avg: number;
}

/**
 * Daily points from the first measured day in the range to the last one, with a trailing
 * `window`-day mean (measurements before the range feed the first averages).
 */
export function restingHrTrend(samples: readonly HrSampleLike[], range: DateRange, window = 7): HrTrendPoint[] {
  const daily = dailyHeartRate(samples).filter((d) => compareDates(d.date, range.end) <= 0);
  const inside = daily.filter((d) => inRange(d.date, range));
  const first = inside[0];
  const last = inside.at(-1);
  if (!first || !last) return [];
  const byDate = new Map(daily.map((d) => [d.date, d.bpm] as const));
  const points: HrTrendPoint[] = [];
  let carried: number | null = null;
  for (const date of datesBetween(first.date, last.date)) {
    const windowValues = daily
      .filter((d) => compareDates(d.date, date) <= 0 && diffDays(d.date, date) < window)
      .map((d) => d.bpm);
    const avg: number | null = mean1(windowValues) ?? carried;
    if (avg === null) continue;
    carried = avg;
    points.push({ date, bpm: byDate.get(date) ?? null, avg });
  }
  return points;
}
