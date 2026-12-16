/**
 * Food detail (screen 90): energy split and the nutrition label rows for the chosen portion.
 * Unknown values stay null (shown as "—"), never zero.
 */
import type { nutrition } from '@aurafit/core';

export type LabelKey =
  | 'kcal'
  | 'carb_g'
  | 'sugar_g'
  | 'fiber_g'
  | 'protein_g'
  | 'fat_g'
  | 'sat_fat_g'
  | 'cholesterol_mg'
  | 'sodium_mg'
  | 'caffeine_mg'
  | 'alcohol_g';

export interface LabelRow {
  key: LabelKey;
  /** null = no data. */
  value: number | null;
  unit: 'kcal' | 'g' | 'mg';
  /** 1 = indented under the row above (sugar, fiber under carbs; saturated under fat). */
  level: 0 | 1;
  bold: boolean;
}

const known = (value: number, key: string, missing: readonly string[]) => (missing.includes(key) ? null : value);

/**
 * Share of energy (0–100, rounded) from protein, carbs and fat, relative to their sum so the
 * three add up to about 100. Null for a macro without data, or when no macro is known.
 */
export function energySplit(n: nutrition.Nutrients, missing: readonly string[] = []) {
  const p = known(n.protein_g, 'protein_g', missing);
  const c = known(n.carb_g, 'carb_g', missing);
  const f = known(n.fat_g, 'fat_g', missing);
  const total = 4 * (p ?? 0) + 4 * (c ?? 0) + 9 * (f ?? 0);
  const pct = (v: number | null, factor: number) => (v == null || total <= 0 ? null : Math.round((factor * v * 100) / total));
  return { protein: pct(p, 4), carb: pct(c, 4), fat: pct(f, 9) };
}

/** Label rows in reading order. Caffeine and alcohol only when present. */
export function labelRows(n: nutrition.Nutrients, extras: nutrition.ExtraNutrients | null, missing: readonly string[] = []): LabelRow[] {
  const row = (key: LabelKey, value: number | null, unit: LabelRow['unit'], level: 0 | 1 = 0, bold = false): LabelRow => ({ key, value, unit, level, bold });
  const rows: LabelRow[] = [
    row('kcal', n.kcal, 'kcal', 0, true),
    row('carb_g', known(n.carb_g, 'carb_g', missing), 'g', 0, true),
    row('sugar_g', known(n.sugar_g, 'sugar_g', missing), 'g', 1),
    row('fiber_g', known(n.fiber_g, 'fiber_g', missing), 'g', 1),
    row('protein_g', known(n.protein_g, 'protein_g', missing), 'g', 0, true),
    row('fat_g', known(n.fat_g, 'fat_g', missing), 'g', 0, true),
    row('sat_fat_g', extras?.sat_fat_g ?? null, 'g', 1),
    row('cholesterol_mg', extras?.cholesterol_mg ?? null, 'mg'),
    row('sodium_mg', known(n.sodium_mg, 'sodium_mg', missing), 'mg'),
  ];
  if (extras?.caffeine_mg) rows.push(row('caffeine_mg', extras.caffeine_mg, 'mg'));
  if (extras?.alcohol_g) rows.push(row('alcohol_g', extras.alcohol_g, 'g'));
  return rows;
}

/** "HAP-211054" from "vdd:dish:HAP-211054", "10001" from "vdd:ingredient:10001". */
export function vddCode(builtinId: string | null | undefined): string | null {
  return builtinId?.startsWith('vdd:') ? builtinId.split(':').pop() ?? null : null;
}
