/**
 * Manually entered foods: "Thêm nhanh calo" (quick add) and "Tạo món mới" (a custom food saved to
 * My foods). `saved_foods` has no serving columns, so a custom food's serving travels in its name:
 * "Bánh cuốn nhà làm (1 đĩa, 200 g)" – `encodeSavedFoodName` / `decodeSavedFoodName`.
 */
import type { ServingSize } from './foodDb';
import { kcalFromMacros, roundNutrients, type NutrientLike } from './nutrients';
import type { Nutrients } from './types';

/** Typed values; null / undefined / NaN = left empty. */
export type ManualNutrientInput = Partial<Record<keyof Nutrients, number | null | undefined>>;

const val = (v: number | null | undefined): number | null =>
  typeof v === 'number' && Number.isFinite(v) && v >= 0 ? v : null;

/**
 * Nutrients for a manual entry. kcal left empty is computed from the macros (4·P + 4·C + 9·F);
 * missing macros count as 0. null when nothing positive was entered.
 */
export function resolveManualNutrients(input: ManualNutrientInput): Nutrients | null {
  const macros = { protein_g: val(input.protein_g) ?? 0, carb_g: val(input.carb_g) ?? 0, fat_g: val(input.fat_g) ?? 0 };
  const kcal = val(input.kcal) ?? kcalFromMacros(macros);
  if (!(kcal > 0) && macros.protein_g + macros.carb_g + macros.fat_g <= 0) return null;
  return roundNutrients({
    kcal,
    ...macros,
    fiber_g: val(input.fiber_g) ?? 0,
    sugar_g: val(input.sugar_g) ?? 0,
    sodium_mg: val(input.sodium_mg) ?? 0,
  });
}

/**
 * kcal implied by the macros when it differs from the entered kcal by more than `tolerance`
 * (and 30 kcal) – a hint to re-check a label; null when consistent or no macros given.
 */
export function macroKcalMismatch(n: NutrientLike, tolerance = 0.25): number | null {
  const implied = kcalFromMacros(n);
  const kcal = typeof n.kcal === 'number' ? n.kcal : 0;
  if (implied <= 0 || kcal <= 0) return null;
  const diff = Math.abs(implied - kcal);
  return diff > 30 && diff > tolerance * Math.max(kcal, implied) ? implied : null;
}

const NUM = String.raw`(\d*\s*½|\d+(?:[.,]\d+)?)`;
const LEADING = new RegExp(String.raw`^\s*${NUM}\s*(.*)$`);
const WEIGHT = /^(\d+(?:[.,]\d+)?)\s*(g|gr|gram|grams|ml)$/i;

function toNumber(s: string): number {
  const t = s.replace(/\s/g, '');
  if (t.endsWith('½')) return (t.length > 1 ? Number(t.slice(0, -1)) : 0) + 0.5;
  return Number(t.replace(',', '.'));
}

/**
 * Reads a serving label typed by the user: "1 đĩa" → 1 × đĩa, "200 g" → 200 × g, "½ ổ",
 * "đĩa" → 1 × đĩa (unless `requireNumber`). Unit may be '' ("2"). null for an empty / invalid label.
 */
export function parseServingLabel(
  label: string,
  options: { requireNumber?: boolean } = {},
): { qty: number; unit: string } | null {
  const s = label.trim().replace(/\s+/g, ' ');
  if (!s) return null;
  const m = LEADING.exec(s);
  if (m && m[1]) {
    const qty = toNumber(m[1]);
    if (!(qty > 0) || qty > 10000) return null;
    return { qty, unit: (m[2] ?? '').trim().slice(0, 30) };
  }
  if (options.requireNumber) return null;
  return { qty: 1, unit: s.slice(0, 30) };
}

/** Serving described by a label and an optional weight; `defaultUnit` fills an empty unit. */
export function servingFromLabel(
  label: string,
  grams: number | null | undefined,
  defaultUnit: string,
): ServingSize | null {
  const parsed = parseServingLabel(label);
  if (!parsed) return null;
  const unit = parsed.unit || defaultUnit;
  if (WEIGHT.test(`1 ${unit}`)) {
    const liquid = unit.toLowerCase() === 'ml';
    return { qty: parsed.qty, unit: liquid ? 'ml' : 'g', grams: parsed.qty, ...(liquid ? { liquid } : {}) };
  }
  const g = grams != null && Number.isFinite(grams) && grams > 0 ? grams : null;
  return { qty: parsed.qty, unit, grams: g };
}

const MAX_NAME = 120;

/** Label of a serving as typed back into a name: "1 đĩa", "40 g". */
function servingLabelOf(serving: ServingSize): string {
  const qty = String(Math.round(serving.qty * 100) / 100).replace('.', ',');
  return `${qty} ${serving.unit}`.trim();
}

/**
 * Name stored in `saved_foods.name` for a custom food with a serving: "Granola (40 g)",
 * "Bánh cuốn nhà làm (1 đĩa · 200 g)". Without a serving the name is kept. ≤ 120 characters.
 */
export function encodeSavedFoodName(name: string, serving: ServingSize | null): string {
  const base = name.trim().replace(/\s+/g, ' ');
  if (!serving) return base.slice(0, MAX_NAME);
  const weight =
    serving.grams != null && serving.grams > 0 && !WEIGHT.test(`1 ${serving.unit}`)
      ? ` · ${Math.round(serving.grams)} ${serving.liquid ? 'ml' : 'g'}`
      : '';
  const suffix = ` (${servingLabelOf(serving)}${weight})`;
  return `${base.slice(0, Math.max(1, MAX_NAME - suffix.length)).trim()}${suffix}`.slice(0, MAX_NAME);
}

/**
 * Inverse of `encodeSavedFoodName`: a trailing "(1 đĩa · 200 g)" / "(40 g)" / "(2 cái)" whose label
 * starts with a number becomes the serving. Other parentheses ("Cơm (nhà nấu)") stay in the name.
 */
export function decodeSavedFoodName(full: string): { name: string; serving: ServingSize | null } {
  const trimmed = full.trim();
  const none = { name: trimmed, serving: null };
  const m = /^(.*\S)\s*\(([^()]+)\)$/.exec(trimmed);
  if (!m) return none;
  const parts = m[2]!.split('·').map((s) => s.trim());
  if (parts.length > 2) return none;
  const weight = parts[1] != null ? WEIGHT.exec(parts[1]) : null;
  if (parts[1] != null && !weight) return none;
  const parsed = parseServingLabel(parts[0]!, { requireNumber: true });
  if (!parsed || !parsed.unit) return none;
  if (WEIGHT.test(`1 ${parsed.unit}`)) {
    const liquid = parsed.unit.toLowerCase() === 'ml';
    return {
      name: m[1]!,
      serving: { qty: parsed.qty, unit: liquid ? 'ml' : 'g', grams: parsed.qty, ...(liquid ? { liquid } : {}) },
    };
  }
  const grams = weight ? toNumber(weight[1]!) : null;
  const liquid = weight?.[2]?.toLowerCase() === 'ml';
  return { name: m[1]!, serving: { qty: parsed.qty, unit: parsed.unit, grams, ...(liquid ? { liquid } : {}) } };
}
