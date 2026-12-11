/**
 * Body measures of health tracking v2: blood pressure and waist circumference
 * (`health_samples` types `blood_pressure`, `waist`). Orientation only, not a diagnosis.
 *
 * - Blood pressure categories: 2018 ESC/ESH Guidelines for the management of arterial
 *   hypertension, Table 3 (office BP). The higher of the two categories (systolic / diastolic)
 *   applies. A single reading is not a diagnosis; home readings are averaged over several days.
 * - Waist: IDF Worldwide Definition of the Metabolic Syndrome (2006), ethnic-specific cut-offs –
 *   South / East Asians: ≥ 90 cm men, ≥ 80 cm women.
 */

export type BpCategory = 'optimal' | 'normal' | 'high_normal' | 'grade1' | 'grade2' | 'grade3';

export const BP_CATEGORIES: readonly BpCategory[] = ['optimal', 'normal', 'high_normal', 'grade1', 'grade2', 'grade3'];

/** Lower bounds (mmHg) of each category, systolic and diastolic. */
const BP_FLOORS: Readonly<Record<BpCategory, { sys: number; dia: number }>> = {
  optimal: { sys: 0, dia: 0 },
  normal: { sys: 120, dia: 80 },
  high_normal: { sys: 130, dia: 85 },
  grade1: { sys: 140, dia: 90 },
  grade2: { sys: 160, dia: 100 },
  grade3: { sys: 180, dia: 110 },
};

export const BP_INPUT_RANGE = {
  systolic: { min: 50, max: 300 },
  diastolic: { min: 30, max: 200 },
  pulse: { min: 25, max: 250 },
} as const;

function categoryOf(value: number, key: 'sys' | 'dia'): number {
  let idx = 0;
  BP_CATEGORIES.forEach((c, i) => {
    if (value >= BP_FLOORS[c][key]) idx = i;
  });
  return idx;
}

export function bpCategory(systolic: number, diastolic: number): BpCategory {
  const i = Math.max(categoryOf(systolic, 'sys'), categoryOf(diastolic, 'dia'));
  return BP_CATEGORIES[i]!;
}

export function bpTone(category: BpCategory): 'good' | 'warn' | 'bad' {
  if (category === 'optimal' || category === 'normal') return 'good';
  if (category === 'high_normal') return 'warn';
  return 'bad';
}

export function isPlausibleBp(systolic: number, diastolic: number): boolean {
  const r = BP_INPUT_RANGE;
  return (
    Number.isFinite(systolic) &&
    Number.isFinite(diastolic) &&
    systolic >= r.systolic.min &&
    systolic <= r.systolic.max &&
    diastolic >= r.diastolic.min &&
    diastolic <= r.diastolic.max &&
    systolic > diastolic
  );
}

export type BpArm = 'left' | 'right';

export interface BpMetadata {
  diastolic: number;
  pulse?: number | null;
  arm?: BpArm | null;
  note?: string | null;
}

const num = (v: unknown): number | null => (typeof v === 'number' && Number.isFinite(v) ? v : null);

export function parseBpMetadata(metadata: unknown): BpMetadata | null {
  if (!metadata || typeof metadata !== 'object') return null;
  const m = metadata as Record<string, unknown>;
  const diastolic = num(m.diastolic);
  if (diastolic == null) return null;
  return {
    diastolic,
    pulse: num(m.pulse),
    arm: m.arm === 'left' || m.arm === 'right' ? m.arm : null,
    note: typeof m.note === 'string' && m.note.trim() ? m.note.trim().slice(0, 300) : null,
  };
}

export function bpMetadata(input: BpMetadata): Record<string, string | number> {
  const out: Record<string, string | number> = { diastolic: Math.round(input.diastolic) };
  if (input.pulse != null) out.pulse = Math.round(input.pulse);
  if (input.arm) out.arm = input.arm;
  const note = input.note?.trim();
  if (note) out.note = note.slice(0, 300);
  return out;
}

export interface BpReading {
  systolic: number;
  diastolic: number;
  local_date: string;
}

/** Mean of readings (rounded), e.g. the last 7 days of home readings. */
export function averageBp(readings: readonly BpReading[]): { systolic: number; diastolic: number; count: number } | null {
  if (readings.length === 0) return null;
  const sys = readings.reduce((s, r) => s + r.systolic, 0) / readings.length;
  const dia = readings.reduce((s, r) => s + r.diastolic, 0) / readings.length;
  return { systolic: Math.round(sys), diastolic: Math.round(dia), count: readings.length };
}

/** IDF 2006 cut-offs for South / East Asian adults (cm). */
export const WAIST_CUTOFF_CM = { male: 90, female: 80 } as const;
export const WAIST_INPUT_RANGE = { min: 30, max: 250 } as const;

/**
 * `above` when the waist is at or over the IDF cut-off for the sex; `null` when sex is unknown
 * (no threshold is shown rather than guessing).
 */
export function waistStatus(waistCm: number, sex: 'male' | 'female' | null | undefined): 'below' | 'above' | null {
  if (!sex || !Number.isFinite(waistCm)) return null;
  return waistCm >= WAIST_CUTOFF_CM[sex] ? 'above' : 'below';
}

/** Waist-to-height ratio (two decimals), or null without a height. */
export function waistToHeight(waistCm: number, heightCm: number | null | undefined): number | null {
  if (!heightCm || !(heightCm > 0) || !(waistCm > 0)) return null;
  return Math.round((waistCm / heightCm) * 100) / 100;
}
