/**
 * Food detail (screen 90): energy split and the nutrition label rows for the chosen portion.
 * Unknown values stay null (shown as "—"), never zero.
 */
import { nutrition } from '@aurafit/core';

import { gramsPerServing, itemExtras, itemNutrients, type TrayFood, type TrayItem } from './tray';

export type LabelKey =
  | 'kcal'
  | 'water_g'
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

/** Label rows in reading order. Water only when the source has it; caffeine and alcohol only when present. */
export function labelRows(
  n: nutrition.Nutrients,
  extras: nutrition.ExtraNutrients | null,
  missing: readonly string[] = [],
  water: number | null = null,
): LabelRow[] {
  const row = (key: LabelKey, value: number | null, unit: LabelRow['unit'], level: 0 | 1 = 0, bold = false): LabelRow => ({ key, value, unit, level, bold });
  const rows: LabelRow[] = [
    row('kcal', n.kcal, 'kcal', 0, true),
    ...(water != null ? [row('water_g', water, 'g')] : []),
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

/**
 * Key of the user's own photo for a food (food_photos.food_key): only foods they made (Món của
 * tôi). Library foods show the system picture that admins set (NUT-23), so they have no key.
 */
export function foodPhotoKey(food: TrayFood): string | null {
  if (food.builtinId) return null;
  if (food.savedFood) return `mine:${food.savedFood.id}`;
  return null;
}

/** Processing level and cooking method of a food, guessed from its name and category. */
export function foodProfileOf(food: TrayFood): nutrition.FoodProfile {
  const builtin = food.builtinId && !food.builtinId.startsWith('vdd:') ? nutrition.FOOD_DB.find((f) => f.id === food.builtinId) : null;
  const kind = food.builtinId?.startsWith('vdd:ingredient:') ? 'ingredient' : food.builtinId?.startsWith('vdd:dish:') ? 'dish' : null;
  return nutrition.guessFoodProfile({ name: food.name, category: builtin?.category ?? null, kind });
}

/** Dish score of what is on the screen (the amount does not change it). Null when data is short. */
export function scoreItem(item: TrayItem): nutrition.FoodScore | null {
  const n = itemNutrients(item);
  const extras = itemExtras(item);
  const perServing = gramsPerServing(item.food);
  const servings = item.mode === 'gram' ? null : item.amount;
  const grams = item.mode === 'gram' ? item.amount : perServing != null && servings != null ? perServing * servings : null;
  if (!(n.kcal > 0)) return null;
  return nutrition.scoreFood({ n, satFat_g: extras.sat_fat_g, missing: item.food.missing ?? [], grams, profile: foodProfileOf(item.food) });
}

/** Water of the chosen portion, when the source gives it per serving. */
export function itemWater(item: TrayItem): number | null {
  const w = item.food.water_g;
  if (w == null) return null;
  const perServing = gramsPerServing(item.food);
  const servings = item.mode === 'gram' ? (perServing ? item.amount / perServing : null) : item.amount;
  return servings == null || !Number.isFinite(servings) ? null : w * servings;
}
