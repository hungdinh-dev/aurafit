/**
 * Blood test results (health tracking v2), stored as `health_samples` type `lab_result` with
 * `metadata.test`. Values are stored in one canonical unit per test; the user may enter the unit
 * printed on the lab sheet (mg/dL is common) and the original value is kept in metadata.
 *
 * The lab's own reference range (printed on the sheet) always wins when entered. The general
 * categories below are shown only as orientation, never as a diagnosis:
 * - Lipids (total cholesterol, LDL, HDL, triglycerides): NCEP ATP III, "Third Report of the
 *   National Cholesterol Education Program Expert Panel", NHLBI 2002, Table II.1-2 (mg/dL).
 * - Fasting plasma glucose and HbA1c: American Diabetes Association, "Standards of Care in
 *   Diabetes" – 2. Diagnosis and Classification (prediabetes / diabetes thresholds).
 * - Uric acid: no general category; only the lab range is used.
 *
 * Conversions (mg/dL → mmol/L): cholesterol ÷ 38.67, triglycerides ÷ 88.57, glucose ÷ 18.016
 * (molar masses 386.65, 885.7, 180.16 g/mol); uric acid mg/dL × 59.48 = µmol/L (168.11 g/mol).
 */

export const LAB_TESTS = ['total_cholesterol', 'ldl', 'hdl', 'triglycerides', 'fasting_glucose', 'hba1c', 'uric_acid'] as const;
export type LabTest = (typeof LAB_TESTS)[number];

export function isLabTest(value: unknown): value is LabTest {
  return typeof value === 'string' && (LAB_TESTS as readonly string[]).includes(value);
}

/** Canonical unit stored in `health_samples.unit`. */
export type LabUnit = 'mmol/L' | '%' | 'umol/L';
/** Units a user can type a value in. */
export type LabEntryUnit = LabUnit | 'mg/dL';

export const LAB_UNIT: Readonly<Record<LabTest, LabUnit>> = {
  total_cholesterol: 'mmol/L',
  ldl: 'mmol/L',
  hdl: 'mmol/L',
  triglycerides: 'mmol/L',
  fasting_glucose: 'mmol/L',
  hba1c: '%',
  uric_acid: 'umol/L',
};

/** Units offered when entering a test (canonical first). */
export const LAB_ENTRY_UNITS: Readonly<Record<LabTest, readonly LabEntryUnit[]>> = {
  total_cholesterol: ['mmol/L', 'mg/dL'],
  ldl: ['mmol/L', 'mg/dL'],
  hdl: ['mmol/L', 'mg/dL'],
  triglycerides: ['mmol/L', 'mg/dL'],
  fasting_glucose: ['mmol/L', 'mg/dL'],
  hba1c: ['%'],
  uric_acid: ['umol/L', 'mg/dL'],
};

/** mg/dL per canonical unit (mmol/L, or µmol/L for uric acid). */
const MGDL_PER_CANONICAL: Readonly<Record<LabTest, number | null>> = {
  total_cholesterol: 38.67,
  ldl: 38.67,
  hdl: 38.67,
  triglycerides: 88.57,
  fasting_glucose: 18.016,
  hba1c: null,
  uric_acid: 1 / 59.48,
};

/** Decimals shown / stored for each canonical unit. */
export const LAB_DECIMALS: Readonly<Record<LabTest, number>> = {
  total_cholesterol: 2,
  ldl: 2,
  hdl: 2,
  triglycerides: 2,
  fasting_glucose: 1,
  hba1c: 1,
  uric_acid: 0,
};

/** Plausible values in the canonical unit (input validation, not health ranges). */
export const LAB_INPUT_RANGE: Readonly<Record<LabTest, { min: number; max: number }>> = {
  total_cholesterol: { min: 1, max: 20 },
  ldl: { min: 0.2, max: 15 },
  hdl: { min: 0.1, max: 5 },
  triglycerides: { min: 0.1, max: 60 },
  fasting_glucose: { min: 1, max: 40 },
  hba1c: { min: 3, max: 20 },
  uric_acid: { min: 30, max: 1500 },
};

function roundTo(v: number, decimals: number): number {
  const f = 10 ** decimals;
  return Math.round(v * f) / f;
}

/** A value typed in `unit` → canonical unit (rounded). Throws RangeError for a unit the test does not use. */
export function toCanonicalLab(test: LabTest, value: number, unit: LabEntryUnit): number {
  if (!LAB_ENTRY_UNITS[test].includes(unit)) throw new RangeError(`unsupported_lab_unit:${test}:${unit}`);
  if (unit === LAB_UNIT[test]) return roundTo(value, LAB_DECIMALS[test] + 1);
  const factor = MGDL_PER_CANONICAL[test]!;
  return roundTo(value / factor, LAB_DECIMALS[test] + 1);
}

/** Canonical value → `unit` for display. */
export function fromCanonicalLab(test: LabTest, value: number, unit: LabEntryUnit): number {
  if (unit === LAB_UNIT[test]) return roundTo(value, LAB_DECIMALS[test]);
  const factor = MGDL_PER_CANONICAL[test];
  if (factor == null) throw new RangeError(`unsupported_lab_unit:${test}:${unit}`);
  return roundTo(value * factor, unit === 'mg/dL' && test !== 'uric_acid' ? 0 : 1);
}

export function isPlausibleLab(test: LabTest, canonicalValue: number): boolean {
  const r = LAB_INPUT_RANGE[test];
  return Number.isFinite(canonicalValue) && canonicalValue >= r.min && canonicalValue <= r.max;
}

/** Orientation categories (see the file header for sources). */
export type LabLevel =
  | 'desirable'
  | 'optimal'
  | 'near_optimal'
  | 'normal'
  | 'borderline'
  | 'high'
  | 'very_high'
  | 'low'
  | 'protective'
  | 'prediabetes'
  | 'diabetes_range';

export type LabTone = 'good' | 'warn' | 'bad';

export interface LabCategory {
  level: LabLevel;
  tone: LabTone;
  /** Where the thresholds come from (methodology id). */
  basis: 'atp3' | 'ada';
}

type Band = { below: number; level: LabLevel; tone: LabTone };

/** Thresholds in mg/dL (lipids, glucose) or % (HbA1c); each band applies below `below`. */
const BANDS: Partial<Record<LabTest, { basis: 'atp3' | 'ada'; bands: readonly Band[] }>> = {
  total_cholesterol: {
    basis: 'atp3',
    bands: [
      { below: 200, level: 'desirable', tone: 'good' },
      { below: 240, level: 'borderline', tone: 'warn' },
      { below: Infinity, level: 'high', tone: 'bad' },
    ],
  },
  ldl: {
    basis: 'atp3',
    bands: [
      { below: 100, level: 'optimal', tone: 'good' },
      { below: 130, level: 'near_optimal', tone: 'good' },
      { below: 160, level: 'borderline', tone: 'warn' },
      { below: 190, level: 'high', tone: 'bad' },
      { below: Infinity, level: 'very_high', tone: 'bad' },
    ],
  },
  hdl: {
    basis: 'atp3',
    bands: [
      { below: 40, level: 'low', tone: 'bad' },
      { below: 60, level: 'normal', tone: 'good' },
      { below: Infinity, level: 'protective', tone: 'good' },
    ],
  },
  triglycerides: {
    basis: 'atp3',
    bands: [
      { below: 150, level: 'normal', tone: 'good' },
      { below: 200, level: 'borderline', tone: 'warn' },
      { below: 500, level: 'high', tone: 'bad' },
      { below: Infinity, level: 'very_high', tone: 'bad' },
    ],
  },
  fasting_glucose: {
    basis: 'ada',
    bands: [
      { below: 100, level: 'normal', tone: 'good' },
      { below: 126, level: 'prediabetes', tone: 'warn' },
      { below: Infinity, level: 'diabetes_range', tone: 'bad' },
    ],
  },
  hba1c: {
    basis: 'ada',
    bands: [
      { below: 5.7, level: 'normal', tone: 'good' },
      { below: 6.5, level: 'prediabetes', tone: 'warn' },
      { below: Infinity, level: 'diabetes_range', tone: 'bad' },
    ],
  },
};

/** General category of a canonical value, or null (uric acid / invalid). */
export function labCategory(test: LabTest, canonicalValue: number): LabCategory | null {
  const spec = BANDS[test];
  if (!spec || !Number.isFinite(canonicalValue)) return null;
  // Compare in the unit the thresholds are published in, rounded as a lab prints it.
  const v = test === 'hba1c' ? roundTo(canonicalValue, 1) : Math.round(canonicalValue * MGDL_PER_CANONICAL[test]!);
  const band = spec.bands.find((b) => v < b.below)!;
  return { level: band.level, tone: band.tone, basis: spec.basis };
}

export type RangeFlag = 'low' | 'in_range' | 'high';

/** Against the lab's printed reference range (either bound may be missing). */
export function labRangeFlag(value: number, refLow?: number | null, refHigh?: number | null): RangeFlag | null {
  if (!Number.isFinite(value)) return null;
  if (refLow == null && refHigh == null) return null;
  if (refLow != null && value < refLow) return 'low';
  if (refHigh != null && value > refHigh) return 'high';
  return 'in_range';
}

export interface LabMetadata {
  test: LabTest;
  /** What the user typed and in which unit. */
  entered_value?: number;
  entered_unit?: LabEntryUnit;
  /** The lab's reference range, in the canonical unit. */
  ref_low?: number | null;
  ref_high?: number | null;
  lab?: string | null;
  note?: string | null;
}

const num = (v: unknown): number | null => (typeof v === 'number' && Number.isFinite(v) ? v : null);
const str = (v: unknown, max: number): string | null => (typeof v === 'string' && v.trim() ? v.trim().slice(0, max) : null);

export function parseLabMetadata(metadata: unknown): LabMetadata | null {
  if (!metadata || typeof metadata !== 'object') return null;
  const m = metadata as Record<string, unknown>;
  if (!isLabTest(m.test)) return null;
  const unit = m.entered_unit;
  const out: LabMetadata = { test: m.test };
  const ev = num(m.entered_value);
  if (ev != null) out.entered_value = ev;
  if (typeof unit === 'string' && (LAB_ENTRY_UNITS[m.test] as readonly string[]).includes(unit))
    out.entered_unit = unit as LabEntryUnit;
  out.ref_low = num(m.ref_low);
  out.ref_high = num(m.ref_high);
  out.lab = str(m.lab, 80);
  out.note = str(m.note, 300);
  return out;
}

/** metadata for a new result; drops empty fields. */
export function labMetadata(input: LabMetadata): Record<string, string | number> {
  const out: Record<string, string | number> = { test: input.test };
  if (input.entered_value != null) out.entered_value = input.entered_value;
  if (input.entered_unit) out.entered_unit = input.entered_unit;
  if (input.ref_low != null) out.ref_low = input.ref_low;
  if (input.ref_high != null) out.ref_high = input.ref_high;
  const lab = str(input.lab, 80);
  if (lab) out.lab = lab;
  const note = str(input.note, 300);
  if (note) out.note = note;
  return out;
}

/** Non-HDL cholesterol (total − HDL), when both were measured the same day. */
export function nonHdl(totalMmol: number | null | undefined, hdlMmol: number | null | undefined): number | null {
  if (totalMmol == null || hdlMmol == null || !(totalMmol > hdlMmol)) return null;
  return roundTo(totalMmol - hdlMmol, 2);
}
