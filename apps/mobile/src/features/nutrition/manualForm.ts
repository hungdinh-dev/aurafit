/**
 * Validation of the two manual forms of the "Thêm món" sheet (pure, tested):
 * - "Thêm nhanh calo" – kcal and/or protein · carb · fat (kcal left empty = 4·P + 4·C + 9·F);
 * - "Tạo món mới" – a custom food (name, serving, weight, nutrients of one serving) for My foods.
 * Field texts come straight from the inputs ("1,5", "1.200"); see `parseDecimal`.
 */
import { nutrition } from '@aurafit/core';

import { parseDecimal } from './numberInput';

type Locale = 'vi-VN' | 'en-US';

/** `invalid` – not a number · `tooHigh` – above the field's limit · `required` – must be filled. */
export type FieldError = 'invalid' | 'tooHigh' | 'required';

export const FIELD_MAX = {
  kcal: 5000,
  protein: 500,
  carb: 1000,
  fat: 500,
  fiber: 200,
  sugar: 1000,
  sodium: 20000,
  grams: 5000,
} as const;

export const NAME_MAX = 80;

type NumberKey = keyof typeof FIELD_MAX;

/** An optional number field: empty → null; negative / not a number → invalid. */
export function readNumber(text: string, key: NumberKey, locale: Locale): { value: number | null; error: FieldError | null } {
  if (!text.trim()) return { value: null, error: null };
  const v = parseDecimal(text, locale);
  if (v == null || v < 0) return { value: null, error: 'invalid' };
  if (v > FIELD_MAX[key]) return { value: null, error: 'tooHigh' };
  return { value: v, error: null };
}

export type MacroFields = { kcal: string; protein: string; carb: string; fat: string };
export type DetailFields = { fiber: string; sugar: string; sodium: string };

export interface NutrientResult {
  /** Nutrients to save, or null while something is missing / invalid. */
  nutrients: nutrition.Nutrients | null;
  errors: Partial<Record<NumberKey, FieldError>>;
  /** kcal was left empty and comes from the macros. */
  kcalFromMacros: boolean;
  /** kcal the macros imply when it disagrees with the typed kcal (a hint, not an error). */
  mismatchKcal: number | null;
}

function readNutrients(fields: MacroFields & Partial<DetailFields>, locale: Locale): NutrientResult {
  const errors: NutrientResult['errors'] = {};
  const read = (key: NumberKey, text: string | undefined) => {
    const r = readNumber(text ?? '', key, locale);
    if (r.error) errors[key] = r.error;
    return r.value;
  };
  const input: nutrition.ManualNutrientInput = {
    kcal: read('kcal', fields.kcal),
    protein_g: read('protein', fields.protein),
    carb_g: read('carb', fields.carb),
    fat_g: read('fat', fields.fat),
    fiber_g: read('fiber', fields.fiber),
    sugar_g: read('sugar', fields.sugar),
    sodium_mg: read('sodium', fields.sodium),
  };
  const resolved = nutrition.resolveManualNutrients(input);
  if (!resolved && !errors.kcal) errors.kcal = 'required';
  if (resolved && resolved.kcal > FIELD_MAX.kcal) errors.kcal = 'tooHigh';
  const ok = Object.keys(errors).length === 0;
  return {
    nutrients: ok ? resolved : null,
    errors,
    kcalFromMacros: input.kcal == null && !!resolved,
    mismatchKcal: input.kcal != null && resolved ? nutrition.macroKcalMismatch(resolved) : null,
  };
}

/** "Thêm nhanh calo": name optional (the caller fills "Thêm nhanh"). */
export function parseQuickAdd(fields: MacroFields & { name: string }, locale: Locale): NutrientResult & { name: string } {
  return { ...readNutrients(fields, locale), name: fields.name.trim().replace(/\s+/g, ' ').slice(0, NAME_MAX) };
}

export type CreateFoodFields = MacroFields & DetailFields & { name: string; serving: string; grams: string };

export interface CreateFoodResult extends NutrientResult {
  name: string;
  /** Serving of the food; null = "1 phần" without a weight. */
  serving: nutrition.ServingSize | null;
  /** The name stored in `saved_foods.name` (serving encoded). */
  savedName: string;
  nameError: FieldError | null;
  servingError: FieldError | null;
  gramsError: FieldError | null;
  /** Ready to save. */
  valid: boolean;
}

/**
 * "Tạo món mới". `defaultUnit` = the translated "phần" for a label without a unit ("2" → 2 phần).
 * A plain "1 phần" with no weight is no serving at all (stored as the bare name).
 */
export function parseCreateFood(fields: CreateFoodFields, locale: Locale, defaultUnit: string): CreateFoodResult {
  const n = readNutrients(fields, locale);
  const name = fields.name.trim().replace(/\s+/g, ' ');
  const nameError: FieldError | null = !name ? 'required' : name.length > NAME_MAX ? 'tooHigh' : null;
  const grams = readNumber(fields.grams, 'grams', locale);
  const gramsError = grams.error ?? (grams.value === 0 ? 'invalid' : null);
  let serving: nutrition.ServingSize | null = null;
  let servingError: FieldError | null = null;
  const label = fields.serving.trim();
  if (label) {
    serving = nutrition.servingFromLabel(label, grams.value, defaultUnit);
    if (!serving) servingError = 'invalid';
  } else if (grams.value) {
    serving = { qty: 1, unit: defaultUnit, grams: grams.value };
  }
  if (serving && serving.qty === 1 && serving.unit.toLowerCase() === defaultUnit.toLowerCase() && serving.grams == null) serving = null;
  const valid = !!n.nutrients && !nameError && !servingError && !gramsError;
  return {
    ...n,
    name,
    serving,
    savedName: name ? nutrition.encodeSavedFoodName(name, serving) : '',
    nameError,
    servingError,
    gramsError,
    valid,
  };
}
