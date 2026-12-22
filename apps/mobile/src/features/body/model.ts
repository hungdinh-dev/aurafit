/**
 * Body-composition reports (HLT-15): the shape the screens use, the entry form, and the mapping to
 * `body_scans`. Pure. The rules on the numbers live in `@aurafit/core` (health/bodyComposition).
 */
import { health, time } from '@aurafit/core';
import type { Tables, TablesInsert } from '@aurafit/db';

export const REGIONS = ['right_arm', 'left_arm', 'trunk', 'right_leg', 'left_leg'] as const;
export type Region = (typeof REGIONS)[number];
export interface RegionValue {
  muscleKg: number | null;
  fatKg: number | null;
}

/** Optional numbers of a sheet, in the order of the form. */
export const MORE_KEYS = ['waterKg', 'softLeanKg', 'visceralLevel', 'bmrKcal', 'waistHipRatio', 'proteinKg', 'mineralKg', 'score'] as const;
export type MoreKey = (typeof MORE_KEYS)[number];

export const MEALS = ['over_4h', '2_4h', 'under_2h'] as const;
export type Meal = (typeof MEALS)[number];
export const TRAININGS = ['before', 'after', 'none'] as const;
export type Training = (typeof TRAININGS)[number];
export interface Conditions {
  meal: Meal | null;
  training: Training | null;
  creatine: boolean;
}

export interface BodyScan {
  id: string;
  /** UTC ISO. */
  measuredAt: string;
  date: time.LocalDate;
  brand: string;
  model: string;
  main: health.BodyMain;
  more: Record<MoreKey, number | null>;
  segments: Partial<Record<Region, RegionValue>>;
  /** Main numbers the app worked out because the field was left empty. */
  calculated: health.BodyMainKey[];
  conditions: Conditions;
}

export const deviceLabel = (s: { brand: string; model: string }) => [s.brand, s.model].filter(Boolean).join(' ');
export const seriesOf = (s: { brand: string; model: string }) => health.bodySeriesKey(s.brand, s.model);
/** InBody prints body water in litres, VISBODY in kilograms; one litre counts as one kilogram. */
export const waterUnit = (brand: string): 'L' | 'kg' => (/inbody/i.test(brand) ? 'L' : 'kg');

// ---------------------------------------------------------------------------------------------
// Rows

type Row = Tables<'body_scans'>;
const num = (v: unknown): number | null => {
  const n = v === null || v === undefined || v === '' ? Number.NaN : Number(v);
  return Number.isFinite(n) ? n : null;
};
const isObject = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);
const oneOf = <T extends string>(list: readonly T[], v: unknown): T | null => (list.includes(v as T) ? (v as T) : null);

const MAIN_COLUMN = {
  weightKg: 'weight_kg',
  fatKg: 'body_fat_mass_kg',
  fatPct: 'body_fat_pct',
  leanKg: 'fat_free_mass_kg',
  muscleKg: 'skeletal_muscle_mass_kg',
} as const satisfies Record<health.BodyMainKey, keyof Row>;

const MORE_COLUMN = {
  waterKg: 'total_body_water_kg',
  softLeanKg: 'soft_lean_mass_kg',
  visceralLevel: 'visceral_fat_level',
  bmrKcal: 'bmr_kcal',
  waistHipRatio: 'waist_hip_ratio',
  proteinKg: 'protein_kg',
  mineralKg: 'mineral_kg',
  score: 'device_score',
} as const satisfies Record<MoreKey, keyof Row>;

export function scanFromRow(r: Row): BodyScan {
  const main = {} as health.BodyMain;
  for (const k of health.BODY_MAIN_KEYS) main[k] = num(r[MAIN_COLUMN[k]]);
  const more = {} as Record<MoreKey, number | null>;
  for (const k of MORE_KEYS) more[k] = num(r[MORE_COLUMN[k]]);
  const segments: BodyScan['segments'] = {};
  if (isObject(r.segments)) {
    for (const region of REGIONS) {
      const v = r.segments[region];
      if (!isObject(v)) continue;
      const value = { muscleKg: num(v.muscle_kg), fatKg: num(v.fat_kg) };
      if (value.muscleKg !== null || value.fatKg !== null) segments[region] = value;
    }
  }
  const listed = isObject(r.extras) && Array.isArray(r.extras.calculated) ? r.extras.calculated : [];
  const c = isObject(r.conditions) ? r.conditions : {};
  return {
    id: r.id,
    measuredAt: r.measured_at,
    date: r.local_date,
    brand: r.device_brand,
    model: r.device_model,
    main,
    more,
    segments,
    calculated: health.BODY_MAIN_KEYS.filter((k) => listed.includes(MAIN_COLUMN[k])),
    conditions: { meal: oneOf(MEALS, c.meal), training: oneOf(TRAININGS, c.training), creatine: c.creatine === true },
  };
}

// ---------------------------------------------------------------------------------------------
// Form

export const DEVICE_KEYS = ['inbody', 'visbody', 'other'] as const;
export type DeviceKey = (typeof DEVICE_KEYS)[number];
export const DEVICES: Record<Exclude<DeviceKey, 'other'>, { brand: string; model: string }> = {
  inbody: { brand: 'InBody', model: '270' },
  visbody: { brand: 'VISBODY', model: 'S30' },
};

export interface BodyForm {
  device: DeviceKey;
  /** Used when `device` is 'other'. */
  brand: string;
  model: string;
  date: time.LocalDate;
  /** Minutes after local midnight. */
  minutes: number;
  main: Record<health.BodyMainKey, string>;
  more: Record<MoreKey, string>;
  segments: Record<Region, { muscleKg: string; fatKg: string }>;
  conditions: Conditions;
  method: 'manual' | 'photo';
}

/** Accepted ranges, the same as the checks of `body_scans`. */
export const RANGES: Record<health.BodyMainKey | MoreKey, readonly [number, number]> = {
  weightKg: [25, 350],
  fatKg: [0, 250],
  fatPct: [1, 75],
  leanKg: [10, 250],
  muscleKg: [5, 150],
  waterKg: [5, 200],
  softLeanKg: [10, 250],
  visceralLevel: [0, 60],
  bmrKcal: [500, 6000],
  waistHipRatio: [0.4, 2],
  proteinKg: [1, 60],
  mineralKg: [0.5, 20],
  score: [0, 200],
};
const SEGMENT_RANGE = [0, 120] as const;

const fill = <K extends string, V>(keys: readonly K[], value: (k: K) => V) =>
  Object.fromEntries(keys.map((k) => [k, value(k)])) as Record<K, V>;

export function emptyForm(date: time.LocalDate, minutes: number, last: { brand: string; model: string } | null = null): BodyForm {
  return {
    ...deviceFields(last),
    date,
    minutes,
    main: fill(health.BODY_MAIN_KEYS, () => ''),
    more: fill(MORE_KEYS, () => ''),
    segments: fill(REGIONS, () => ({ muscleKg: '', fatKg: '' })),
    conditions: { meal: null, training: null, creatine: false },
    method: 'manual',
  };
}

function deviceFields(d: { brand: string; model: string } | null): Pick<BodyForm, 'device' | 'brand' | 'model'> {
  if (!d) return { device: 'inbody', brand: '', model: '' };
  for (const key of ['inbody', 'visbody'] as const) {
    if (seriesOf(DEVICES[key]) === seriesOf(d)) return { device: key, brand: '', model: '' };
  }
  return { device: 'other', brand: d.brand, model: d.model };
}

/** Typed numbers of a saved sheet; numbers the app worked out stay empty, so they follow an edit. */
export function formOf(scan: BodyScan, timeZone: string, decimal: ',' | '.'): BodyForm {
  const text = (v: number | null) => (v === null ? '' : String(v).replace('.', decimal));
  return {
    ...deviceFields(scan),
    date: scan.date,
    minutes: time.localMinutesOfDay(scan.measuredAt, timeZone),
    main: fill(health.BODY_MAIN_KEYS, (k) => (scan.calculated.includes(k) ? '' : text(scan.main[k]))),
    more: fill(MORE_KEYS, (k) => text(scan.more[k])),
    segments: fill(REGIONS, (r) => ({
      muscleKg: text(scan.segments[r]?.muscleKg ?? null),
      fatKg: text(scan.segments[r]?.fatKg ?? null),
    })),
    conditions: { ...scan.conditions },
    method: 'manual',
  };
}

/** "73,1" / "73.1" → 73.1; empty → null; anything else → NaN. */
export function parseNumber(text: string): number | null {
  const s = text.trim();
  if (s === '') return null;
  return /^\d{1,4}([.,]\d{1,3})?$/.test(s) ? Number(s.replace(',', '.')) : Number.NaN;
}

const inRange = (v: number, [lo, hi]: readonly [number, number]) => v >= lo && v <= hi;

export interface FormReading {
  main: health.BodyMain;
  calculated: health.BodyMainKey[];
  more: Record<MoreKey, number | null>;
  segments: Partial<Record<Region, RegionValue>>;
  /** Fields that are not a number or outside the accepted range: they block saving. */
  invalid: Set<string>;
  check: health.BodyMainCheck;
  extraIssues: health.BodyExtraIssue[];
}

export function readForm(form: BodyForm): FormReading {
  const invalid = new Set<string>();
  const read = (key: string, text: string, range: readonly [number, number]) => {
    const v = parseNumber(text);
    if (v === null) return null;
    if (!Number.isFinite(v) || !inRange(v, range)) {
      invalid.add(key);
      return null;
    }
    return v;
  };
  const typed = fill(health.BODY_MAIN_KEYS, (k) => read(k, form.main[k], RANGES[k])) as health.BodyMain;
  // A wrong field must not be filled in from the others.
  const { values, calculated } = health.completeBodyMain(typed);
  for (const k of calculated.filter((c) => invalid.has(c) || !inRange(values[c]!, RANGES[c]))) values[k] = null;
  const more = fill(MORE_KEYS, (k) => read(k, form.more[k], RANGES[k]));
  const segments: Partial<Record<Region, RegionValue>> = {};
  for (const r of REGIONS) {
    const value = {
      muscleKg: read(`${r}.muscleKg`, form.segments[r].muscleKg, SEGMENT_RANGE),
      fatKg: read(`${r}.fatKg`, form.segments[r].fatKg, SEGMENT_RANGE),
    };
    if (value.muscleKg !== null || value.fatKg !== null) segments[r] = value;
  }
  return {
    main: values,
    calculated: calculated.filter((k) => values[k] !== null),
    more,
    segments,
    invalid,
    check: health.checkBodyMain(values),
    extraIssues: health.checkBodyExtras({
      leanKg: values.leanKg,
      muscleKg: values.muscleKg,
      softLeanKg: more.softLeanKg,
      waterKg: more.waterKg,
      proteinKg: more.proteinKg,
      mineralKg: more.mineralKg,
    }),
  };
}

export const deviceOf = (form: BodyForm) =>
  form.device === 'other' ? { brand: form.brand.trim(), model: form.model.trim() } : DEVICES[form.device];

export const measuredAtOf = (form: Pick<BodyForm, 'date' | 'minutes'>, timeZone: string): Date =>
  time.zonedTimeToUtc(form.date, time.formatTimeOfDay(form.minutes), timeZone);

export function rowOf(form: BodyForm, reading: FormReading, timeZone: string): TablesInsert<'body_scans'> {
  const { brand, model } = deviceOf(form);
  const segments: Record<string, { muscle_kg: number | null; fat_kg: number | null }> = {};
  for (const r of REGIONS) {
    const v = reading.segments[r];
    if (v) segments[r] = { muscle_kg: v.muscleKg, fat_kg: v.fatKg };
  }
  const { meal, training, creatine } = form.conditions;
  return {
    measured_at: measuredAtOf(form, timeZone).toISOString(),
    local_date: form.date,
    device_brand: brand,
    device_model: model,
    input_method: form.method,
    weight_kg: reading.main.weightKg!,
    body_fat_mass_kg: reading.main.fatKg,
    body_fat_pct: reading.main.fatPct,
    fat_free_mass_kg: reading.main.leanKg,
    skeletal_muscle_mass_kg: reading.main.muscleKg,
    ...(Object.fromEntries(MORE_KEYS.map((k) => [MORE_COLUMN[k], reading.more[k]])) as object),
    segments,
    extras: reading.calculated.length > 0 ? { calculated: reading.calculated.map((k) => MAIN_COLUMN[k]) } : {},
    conditions: { ...(meal ? { meal } : {}), ...(training ? { training } : {}), creatine },
  };
}
