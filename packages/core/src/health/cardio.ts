/**
 * Cardio sessions & heart rate (Cardio & nhịp tim report). Stored as `health_samples` rows:
 *   type 'cardio_session', unit 'min', value = duration in minutes, start_at / end_at,
 *   metadata { activity, distance_m, avg_hr, max_hr, kcal, rpe, note }
 *   type 'resting_hr' / 'heart_rate', unit 'bpm'.
 *
 * Formulas:
 * - HRmax: Tanaka, Monahan & Seals 2001 – 208 − 0.7 × age (user override wins).
 * - Zones by %HRmax: Z1 50–60 · Z2 60–70 · Z3 70–80 · Z4 80–90 · Z5 90–100 %.
 * - Energy of a session (HLT-08, research 06): gross = MET × kg × hours (or the device's kcal),
 *   net = gross − BMR ÷ 24 × hours. Source priority device → speed → heart-rate reserve → MET
 *   table. Speed: ACSM walking / running equations, 2024 Compendium cycling bands. Heart rate:
 *   %HRR ≈ %VO₂R (Swain 1997), VO₂max = 15.3 × HRmax ÷ HRrest (Uth 2004). Table: 2024 Adult
 *   Compendium (Herrmann 2024) for run / walk / cycle / swim / weights; the other activities keep
 *   their 2011 Compendium (Ainsworth 2011) value until re-checked.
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

/**
 * Typical MET per activity – used when neither the speed nor the heart rate gives a better
 * estimate. run / walk / cycle / swim: 2024 Adult Compendium (Herrmann 2024, research 06 §2.1
 * [B1]); the other activities: 2011 Compendium (Ainsworth 2011), not yet re-checked. Codes in
 * comments.
 */
export const CARDIO_MET: Readonly<Record<CardioActivity, number>> = {
  run: 9.8, // 2024 · 12050 running 6 mph (9.7 km/h)
  walk: 3.5, // 2024 · 17190 walking 2.8–3.2 mph, level, moderate pace
  cycle: 7.5, // 2024 · 01015 bicycling, general
  swim: 6.0, // 2024 · 18310 swimming, leisurely, general
  row: 7.0, // 2011 · 02071 rowing, stationary, moderate effort
  elliptical: 5.0, // 2011 · 02048 elliptical trainer, moderate effort
  jump_rope: 11.8, // 2011 · 15552 rope jumping, moderate pace, 100–120 skips/min
  hiit: 8.0, // 2011 · 02040 circuit training, vigorous, minimal rest
  stairs: 8.8, // 2011 · 17133 stair climbing, fast pace
  other: 5.0, // AuraFit default (moderate effort)
};

/**
 * Cycling MET by speed (2024 Compendium 01010–01060, research 06 §2.1 [B1]):
 * `[upper bound km/h (exclusive), MET]`.
 */
export const CYCLING_SPEED_MET: readonly (readonly [number, number])[] = [
  [16, 4.0], // 01010
  [19.3, 6.8], // 01020
  [22.5, 8.0], // 01030
  [25.7, 10.0], // 01040
  [30.6, 12.0], // 01050
  [Infinity, 15.8], // 01060
];

/** Speed ranges (km/h) where the ACSM metabolic equations hold (research 06 §2.1 [B2]). */
export const ACSM_WALK_KMH = { min: 3, max: 7.5 } as const;
export const ACSM_RUN_KMH = { min: 6.5, max: 25 } as const;
/** Above this the cycling bands are not plausible (car, e-bike, GPS glitch). */
export const CYCLING_MAX_KMH = 60;
/** 1 MET = 3.5 ml O₂ · kg⁻¹ · min⁻¹ (resting VO₂). */
export const VO2_PER_MET = 3.5;
/** ACSM horizontal VO₂ cost (ml/kg per metre): walking 0.1, running 0.2. */
const ACSM_WALK_COST = 0.1;
const ACSM_RUN_COST = 0.2;
/** ACSM vertical VO₂ cost (ml/kg per metre × grade): walking 1.8, running 0.9. */
const ACSM_WALK_GRADE_COST = 1.8;
const ACSM_RUN_GRADE_COST = 0.9;
/** Treadmill incline the app accepts (%); downhill counts as level. */
export const INCLINE_MAX_PCT = 25;

const round1 = (x: number): number => Math.round(x * 10) / 10;
const isPositive = (x: number | null | undefined): x is number => x != null && Number.isFinite(x) && x > 0;

/** Incline as a fraction (0–0.25): missing, negative or invalid → 0 (level). */
export function inclineFraction(inclinePct: number | null | undefined): number {
  if (inclinePct == null || !Number.isFinite(inclinePct) || inclinePct <= 0) return 0;
  return Math.min(inclinePct, INCLINE_MAX_PCT) / 100;
}

/**
 * Unrounded MET from the speed, `null` when no speed equation applies: ACSM walking
 * (3–7.5 km/h, VO₂ = 0.1·v + 1.8·v·grade + 3.5) and running (6.5–25 km/h,
 * VO₂ = 0.2·v + 0.9·v·grade + 3.5), v in m/min, grade = treadmill incline ÷ 100 (0–25 %),
 * MET = VO₂ ÷ 3.5 (research 06 [B2]); cycling ≤ 60 km/h by 2024 Compendium band ([B1]).
 * Other activities have no speed equation.
 */
export function speedMet(
  activity: CardioActivity | 'gym',
  speedKmh: number | null | undefined,
  inclinePct?: number | null,
): number | null {
  if (!isPositive(speedKmh)) return null;
  const v = speedKmh;
  const mPerMin = (v * 1000) / 60;
  const grade = inclineFraction(inclinePct);
  if (activity === 'walk' && v >= ACSM_WALK_KMH.min && v <= ACSM_WALK_KMH.max) {
    return (ACSM_WALK_COST * mPerMin + ACSM_WALK_GRADE_COST * mPerMin * grade + VO2_PER_MET) / VO2_PER_MET;
  }
  if (activity === 'run' && v >= ACSM_RUN_KMH.min && v <= ACSM_RUN_KMH.max) {
    return (ACSM_RUN_COST * mPerMin + ACSM_RUN_GRADE_COST * mPerMin * grade + VO2_PER_MET) / VO2_PER_MET;
  }
  if (activity === 'cycle' && v <= CYCLING_MAX_KMH) {
    const band = CYCLING_SPEED_MET.find(([max]) => v < max);
    return band ? band[1] : null;
  }
  return null;
}

/**
 * MET of a session, rounded to 0.1: the speed equation when one applies ({@link speedMet}),
 * otherwise the activity's table value. Kept for the gross-kcal display; new code should use
 * {@link sessionEnergy}, which also applies the heart rate and returns net kcal.
 */
export function estimateMet(activity: CardioActivity, speedKmh?: number | null, inclinePct?: number | null): number {
  const bySpeed = speedMet(activity, speedKmh, inclinePct);
  return bySpeed === null ? CARDIO_MET[activity] : round1(bySpeed);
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
  /** Treadmill incline (%), walk / run only; `null` → level. */
  inclinePct?: number | null;
  avgHr?: number | null;
  maxHr?: number | null;
  /** kcal entered by the user (or a device); `null` → estimated from MET. */
  kcal?: number | null;
  /** What `kcal` measures (HLT-08 BR-3); missing → 'active' (watch "active energy"). */
  kcalKind?: DeviceKcalKind | null;
  /** 1–10 (WHO / Borg CR10 style). */
  rpe?: number | null;
  note?: string | null;
  source?: HealthSource;
}

/** `health_samples.metadata` of a cardio session (snake_case like the column docs). */
export interface CardioMetadata {
  activity: CardioActivity;
  distance_m: number | null;
  /** Treadmill incline (%), 0.5–25; null when level or not stored. */
  incline_pct: number | null;
  avg_hr: number | null;
  max_hr: number | null;
  kcal: number | null;
  /** 'active' | 'total' (HLT-08 §6), null when not stored. */
  kcal_kind: DeviceKcalKind | null;
  rpe: number | null;
  note: string | null;
}

const isKcalKind = (v: unknown): v is DeviceKcalKind => v === 'active' || v === 'total';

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
    incline_pct: numOrNull(m['incline_pct'], 0.5, INCLINE_MAX_PCT),
    avg_hr: numOrNull(m['avg_hr'], 20, 260),
    max_hr: numOrNull(m['max_hr'], 20, 260),
    kcal: numOrNull(m['kcal'], 0, 20_000),
    kcal_kind: isKcalKind(m['kcal_kind']) ? m['kcal_kind'] : null,
    rpe: numOrNull(m['rpe'], 1, 10),
    note,
  };
}

/** Metadata object to store (null / empty fields left out; `kcalKind` only next to a kcal). */
export function cardioMetadata(input: {
  activity: CardioActivity;
  distanceM?: number | null;
  inclinePct?: number | null;
  avgHr?: number | null;
  maxHr?: number | null;
  kcal?: number | null;
  kcalKind?: DeviceKcalKind | null;
  rpe?: number | null;
  note?: string | null;
}): Record<string, string | number> {
  const out: Record<string, string | number> = { activity: input.activity };
  if (input.distanceM != null) out['distance_m'] = Math.round(input.distanceM);
  // Incline only applies on foot; kept to 0.5 % steps like a treadmill display.
  if ((input.activity === 'walk' || input.activity === 'run') && input.inclinePct != null && input.inclinePct > 0) {
    out['incline_pct'] = Math.min(INCLINE_MAX_PCT, Math.max(0.5, Math.round(input.inclinePct * 2) / 2));
  }
  if (input.avgHr != null) out['avg_hr'] = Math.round(input.avgHr);
  if (input.maxHr != null) out['max_hr'] = Math.round(input.maxHr);
  if (input.kcal != null) {
    out['kcal'] = Math.round(input.kcal);
    if (input.kcalKind != null) out['kcal_kind'] = input.kcalKind;
  }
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
    inclinePct: m.incline_pct,
    avgHr: m.avg_hr,
    maxHr: m.max_hr,
    kcal: m.kcal,
    kcalKind: m.kcal_kind,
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
  /** BMR (kcal/day). When given, session kcal are net of resting burn (HLT-08 BR-1). */
  bmrKcal?: number | null;
  /** Resting HR (bpm). With `bmrKcal`, enables the heart-rate-reserve estimate. */
  restHr?: number | null;
}

/** MET of a session (speed from distance when known). */
export function sessionMet(s: Pick<CardioSession, 'activity' | 'durationMin' | 'distanceM' | 'inclinePct'>): number {
  return estimateMet(s.activity, speedKmh(s.durationMin, s.distanceM), s.inclinePct);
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

/**
 * kcal of a session (`null` without entered kcal and without weight).
 * - Without `bmrKcal` (legacy, gross): the entered value as-is, else MET × kg × hours.
 * - With `bmrKcal` (HLT-08, net): {@link cardioSessionEnergy} without heart rate – entered kcal by
 *   its `kcalKind`, else speed → table, minus BMR ÷ 24 × hours. Use `cardioSessionEnergy` with a
 *   resting HR to also apply the heart-rate estimate.
 */
export function sessionKcal(
  s: Pick<CardioSession, 'activity' | 'durationMin' | 'distanceM' | 'kcal' | 'kcalKind'>,
  weightKg: number | null | undefined,
  bmrKcal?: number | null,
): { kcal: number; estimated: boolean } | null {
  if (isPositive(bmrKcal)) return netKcalOf(cardioSessionEnergy(s, { weightKg, bmrKcal }));
  if (s.kcal != null && Number.isFinite(s.kcal)) return { kcal: Math.round(s.kcal), estimated: false };
  const est = estimateCardioKcal({ met: sessionMet(s), weightKg, durationMin: s.durationMin });
  return est === null ? null : { kcal: est, estimated: true };
}

const netKcalOf = (e: SessionEnergy | null): { kcal: number; estimated: boolean } | null =>
  e === null ? null : { kcal: e.netKcal, estimated: e.method !== 'device' };

/** Session kcal for the totals: net (with heart rate) when the context has a BMR, else legacy gross. */
function contextKcal(s: CardioSession, ctx: CardioContext): { kcal: number; estimated: boolean } | null {
  if (!isPositive(ctx.bmrKcal)) return sessionKcal(s, ctx.weightKg);
  return netKcalOf(
    cardioSessionEnergy(s, { weightKg: ctx.weightKg, bmrKcal: ctx.bmrKcal, restHr: ctx.restHr, hrMax: ctx.hrMax }),
  );
}

// ---------------------------------------------------------------------------------------------
// Session energy – net kcal, source priority, error band (HLT-08, research 06 §2)

/** Any logged training session: a cardio activity or a weights session. */
export type SessionActivity = CardioActivity | 'gym';
/** Weights: many exercises, 8–15 reps (light) · big lifts, heavy (heavy). */
export type GymLevel = 'light' | 'heavy';
/** What a device / entered kcal measures: 'active' excludes resting burn, 'total' includes it. */
export type DeviceKcalKind = 'active' | 'total';
export type SessionEnergyMethod = 'device' | 'speed' | 'hr' | 'table';

/**
 * Weights MET (2024 Compendium, research 06 §2.1 [B1]): light 3.5 = 02054 (several exercises,
 * 8–15 reps), heavy 5.0 = 02052 (squat / deadlift, heavy). Weights only use this table: lifting
 * raises the heart rate without a matching oxygen cost and is the hardest to measure ([B10]).
 */
export const GYM_MET: Readonly<Record<GymLevel, number>> = { light: 3.5, heavy: 5.0 };

/**
 * Estimated error per method, as a share of net kcal (research 06 §2.1): device ±30 % (wrist
 * devices err 27–93 %, [B8]), speed ±10 % (ACSM on level ground), heart rate ±20 %, table ±25 %.
 */
export const SESSION_ERROR_SHARE: Readonly<Record<SessionEnergyMethod, number>> = {
  device: 0.3,
  speed: 0.1,
  hr: 0.2,
  table: 0.25,
};

/** Heart rate must be at least this far above resting HR for the HR-reserve method (BR-2). */
export const HR_RESERVE_MIN_DELTA_BPM = 20;
/** Uth 2004 heart-rate-ratio constant: VO₂max ≈ 15.3 × HRmax ÷ HRrest ([B5]). */
export const UTH_VO2MAX_FACTOR = 15.3;

/** Activities whose speed equation is trusted over the heart rate (BR-2: run, walk). */
const SPEED_BEFORE_HR: ReadonlySet<SessionActivity> = new Set<SessionActivity>(['run', 'walk']);
const HOURS_PER_DAY = 24;
const MIN_PER_HOUR = 60;
const round10 = (x: number): number => Math.round(x / 10) * 10;

export interface SessionEnergyInput {
  activity: SessionActivity;
  durationMin: number;
  distanceM?: number | null;
  /** Treadmill incline (%), used by the walk / run speed equations. */
  inclinePct?: number | null;
  /** Average heart rate of the session (bpm). */
  avgHr?: number | null;
  /** Resting heart rate (bpm); the HR method needs it. */
  restHr?: number | null;
  /** HRmax override (bpm, 100–230); else Tanaka from `age` (see {@link resolveHrMax}). */
  hrMax?: number | null;
  /** Weights only; default 'light'. */
  gymLevel?: GymLevel;
  /** kcal from a device / entered by the user; > 0 makes it the source. */
  deviceKcal?: number | null;
  /** Default 'active'. */
  deviceKind?: DeviceKcalKind;
  weightKg: number;
  age?: number | null;
  /** The user's BMR (Mifflin, kcal/day): resting burn = BMR ÷ 24 per hour. */
  bmrKcal: number;
}

export interface SessionEnergy {
  method: SessionEnergyMethod;
  /** MET used, rounded to 0.1 (the kcal use the unrounded value); `null` for a device. */
  met: number | null;
  /** km/h from the distance, `null` without one (or for weights). */
  speedKmh: number | null;
  /** MET × kg × hours, or the device's total. */
  grossKcal: number;
  /** BMR ÷ 24 × hours – burned anyway, already inside TDEE. */
  restKcal: number;
  /** max(0, gross − rest): the "activity kcal" shown to the user. */
  netKcal: number;
  /** net × (1 − error), rounded to 10. */
  lowKcal: number;
  /** net × (1 + error), rounded to 10. */
  highKcal: number;
  /** {@link SESSION_ERROR_SHARE} of the method. */
  errorShare: number;
  /** HR method only: VO₂max estimate (ml/kg/min, 0.1), else `null`. */
  vo2max: number | null;
  /** HR method only: the HRmax used (bpm), else `null`. */
  hrMax: number | null;
}

/** Resting burn during a session: BMR ÷ 24 × hours, rounded (HLT-08 BR-1, research 06 [B3]). */
export function restKcal(bmrKcal: number, durationMin: number): number {
  if (!isPositive(bmrKcal) || !isPositive(durationMin)) return 0;
  return Math.round((bmrKcal / HOURS_PER_DAY) * (durationMin / MIN_PER_HOUR));
}

/**
 * MET from the heart-rate reserve, `null` when not applicable. %HRR ≈ %VO₂R (Swain & Leutholtz
 * 1997, [B4]); VO₂max ≈ 15.3 × HRmax ÷ HRrest (Uth 2004, [B5]); VO₂ = 3.5 + %HRR × (VO₂max − 3.5);
 * MET = VO₂ ÷ 3.5. Valid only with a resting HR and HRrest + 20 ≤ avg HR ≤ HRmax (BR-2).
 */
export function hrReserveMet(input: {
  avgHr: number | null | undefined;
  restHr: number | null | undefined;
  hrMax: number | null | undefined;
}): { met: number; vo2max: number } | null {
  const { avgHr, restHr, hrMax } = input;
  if (!isPositive(avgHr) || !isPositive(restHr) || !isPositive(hrMax)) return null;
  if (avgHr < restHr + HR_RESERVE_MIN_DELTA_BPM || avgHr > hrMax) return null;
  const vo2max = (UTH_VO2MAX_FACTOR * hrMax) / restHr;
  const vo2 = VO2_PER_MET + ((avgHr - restHr) / (hrMax - restHr)) * (vo2max - VO2_PER_MET);
  return { met: vo2 / VO2_PER_MET, vo2max };
}

/**
 * Energy of one training session (HLT-08 BR-1 → BR-3, research 06 §2).
 * Source priority: device kcal first, MET table last; in between run / walk use speed, then heart
 * rate, while cycle, swim and the others use heart rate, then speed (activities without a speed
 * equation go heart rate → table); weights only use the table ({@link GYM_MET}). Device 'active'
 * kcal (e.g. HealthKit activeEnergyBurned, research 06 [B7]) is already net; 'total' has the
 * resting part removed.
 * net = max(0, gross − BMR ÷ 24 × hours); band = net × (1 ± {@link SESSION_ERROR_SHARE}).
 * HRmax: `hrMax` override, else Tanaka 208 − 0.7 × age ({@link resolveHrMax}).
 * @throws RangeError `bmr_must_be_positive`, or `weight_must_be_positive` when a MET method is
 * needed (a device kcal needs no weight).
 */
export function sessionEnergy(input: SessionEnergyInput): SessionEnergy {
  if (!isPositive(input.bmrKcal)) throw new RangeError('bmr_must_be_positive');
  const durationMin = isPositive(input.durationMin) ? input.durationMin : 0;
  const hours = durationMin / MIN_PER_HOUR;
  const rest = restKcal(input.bmrKcal, durationMin);
  const speed = input.activity === 'gym' ? null : speedKmh(durationMin, input.distanceM);

  const build = (
    method: SessionEnergyMethod,
    met: number | null,
    gross: number,
    net: number,
    hr: { vo2max: number; hrMax: number } | null = null,
  ): SessionEnergy => {
    const errorShare = SESSION_ERROR_SHARE[method];
    // Whole percent keeps e.g. 650 × 70 % = 455 exact, so it rounds to 460 (not 450).
    const pct = Math.round(errorShare * 100);
    return {
      method,
      met: met === null ? null : round1(met),
      speedKmh: speed,
      grossKcal: gross,
      restKcal: rest,
      netKcal: net,
      lowKcal: round10((net * (100 - pct)) / 100),
      highKcal: round10((net * (100 + pct)) / 100),
      errorShare,
      vo2max: hr ? round1(hr.vo2max) : null,
      hrMax: hr ? hr.hrMax : null,
    };
  };

  if (isPositive(input.deviceKcal)) {
    const device = Math.round(input.deviceKcal);
    if (input.deviceKind === 'total') return build('device', null, device, Math.max(0, device - rest));
    return build('device', null, device + rest, device);
  }

  if (!isPositive(input.weightKg)) throw new RangeError('weight_must_be_positive');
  const kcalAt = (met: number) => Math.round(met * input.weightKg * hours);

  if (input.activity === 'gym') {
    const met = GYM_MET[input.gymLevel ?? 'light'] ?? GYM_MET.light;
    const gross = kcalAt(met);
    return build('table', met, gross, Math.max(0, gross - rest));
  }

  const bySpeed = speedMet(input.activity, speed, input.inclinePct);
  const hrMax = resolveHrMax({ age: input.age, overrideBpm: input.hrMax }).bpm;
  const byHr = hrReserveMet({ avgHr: input.avgHr, restHr: input.restHr, hrMax });
  if (bySpeed !== null && (byHr === null || SPEED_BEFORE_HR.has(input.activity))) {
    const gross = kcalAt(bySpeed);
    return build('speed', bySpeed, gross, Math.max(0, gross - rest));
  }
  if (byHr !== null) {
    const gross = kcalAt(byHr.met);
    return build('hr', byHr.met, gross, Math.max(0, gross - rest), { vo2max: byHr.vo2max, hrMax });
  }
  const met = CARDIO_MET[input.activity] ?? CARDIO_MET.other;
  const gross = kcalAt(met);
  return build('table', met, gross, Math.max(0, gross - rest));
}

/** Body data for {@link cardioSessionEnergy}. */
export interface SessionBody {
  weightKg: number | null | undefined;
  bmrKcal: number;
  age?: number | null;
  restHr?: number | null;
  hrMax?: number | null;
}

/**
 * {@link sessionEnergy} of a stored cardio session: an entered kcal (> 0) is the device source,
 * of its `kcalKind` (missing → 'active'). `null` when there is no entered kcal and no usable
 * weight. @throws RangeError when `bmrKcal` is not positive.
 */
export function cardioSessionEnergy(
  s: Pick<CardioSession, 'activity' | 'durationMin' | 'distanceM' | 'avgHr' | 'kcal' | 'kcalKind' | 'inclinePct'>,
  body: SessionBody,
): SessionEnergy | null {
  const device = isPositive(s.kcal) ? s.kcal : null;
  if (device === null && !isPositive(body.weightKg)) return null;
  return sessionEnergy({
    activity: s.activity,
    durationMin: s.durationMin,
    distanceM: s.distanceM,
    inclinePct: s.inclinePct,
    avgHr: s.avgHr,
    restHr: body.restHr,
    hrMax: body.hrMax,
    age: body.age,
    deviceKcal: device,
    deviceKind: s.kcalKind ?? 'active',
    // Not read on the device path.
    weightKg: body.weightKg ?? Number.NaN,
    bmrKcal: body.bmrKcal,
  });
}

// ---------------------------------------------------------------------------------------------
// Totals & buckets

export interface CardioTotals {
  sessions: number;
  minutes: number;
  distanceM: number;
  /** Entered + estimated kcal (net of resting burn when the context has a BMR). */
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
    const k = contextKcal(s, ctx);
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
