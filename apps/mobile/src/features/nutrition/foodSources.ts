/**
 * Where the "Thêm món" sheet finds foods: the built-in database (`nutrition.FOOD_DB`, offline),
 * My foods (`saved_foods`) and recently eaten items – turned into `TrayFood`s, searched together
 * and grouped by source; plus the no-query lists (Gần đây · Thường ăn · Món của tôi).
 */
import { nutrition } from '@aurafit/core';
import type { Tables } from '@aurafit/db';

import type { MealSlot } from './analysis';
import { builtinFoodIdOf, parseMarks } from './itemEdit';
import { rankSavedFoods, recentItems, type RecentItem } from './mealOps';
import type { PortionLabels, TrayFood } from './tray';

type MealItemRow = Tables<'meal_items'>;
type MealWithItems = Tables<'meal_entries'> & { meal_items: MealItemRow[] };
type SavedFood = Tables<'saved_foods'> & { saved_food_items: Tables<'saved_food_items'>[] };

const isCombo = (f: SavedFood) => f.kind === 'combo' && f.saved_food_items.length > 0;

/** "1 phần" / "1 serving" – the serving of a food without a known portion. */
export function defaultServing(labels: PortionLabels): nutrition.ServingSize {
  const unit = labels.unitLabel('serving', 1);
  return labels.lang === 'en' ? { qty: 1, unit, unitEn: unit, grams: null } : { qty: 1, unit, grams: null };
}

export function builtinTrayFood(food: nutrition.BuiltinFood, lang: 'vi' | 'en'): TrayFood {
  return {
    key: `db:${food.id}`,
    source: 'builtin',
    name: lang === 'en' ? food.nameEn : food.name,
    per: nutrition.toNutrients(food),
    perExtras: nutrition.builtinExtras(food),
    serving: food.serving,
    builtinId: food.id,
  };
}

/** Display name of a saved food (a custom food's serving suffix is shown as its serving). */
export function savedFoodName(food: SavedFood): string {
  return isCombo(food) ? food.name : nutrition.decodeSavedFoodName(food.name).name;
}

export function savedTrayFood(food: SavedFood, labels: PortionLabels): TrayFood {
  const combo = isCombo(food);
  const decoded = combo ? { name: food.name, serving: null } : nutrition.decodeSavedFoodName(food.name);
  return {
    key: `mine:${food.id}`,
    source: 'mine',
    name: decoded.name,
    per: nutrition.toNutrients(food),
    perExtras: nutrition.toExtras(food),
    serving: decoded.serving ?? defaultServing(labels),
    parts: combo
      ? food.saved_food_items.map((p) => ({ name: p.name, per: nutrition.toNutrients(p), perExtras: nutrition.toExtras(p) }))
      : null,
    savedFood: { id: food.id, use_count: food.use_count },
  };
}

/** A recent item: one "serving" = the portion as it was logged last time. */
export function recentTrayFood(item: MealItemRow, saved: readonly SavedFood[] = []): TrayFood {
  const linked = item.saved_food_id ? saved.find((f) => f.id === item.saved_food_id) : undefined;
  return {
    key: `recent:${nutrition.foldText(item.name)}`,
    source: 'recent',
    name: item.name,
    per: nutrition.toNutrients(item),
    perExtras: nutrition.toExtras(item),
    serving: null,
    logged: { portionText: item.portion_text, quantity: item.quantity > 0 ? item.quantity : 1 },
    savedFood: linked ? { id: linked.id, use_count: linked.use_count } : null,
    barcode: item.barcode,
    builtinId: builtinFoodIdOf(item.clarifications),
    missing: parseMarks(item.clarifications).find(m => m.questionId === 'food.missing')?.optionId.split(',') ?? [],
  };
}

let seq = 0;
const nextKey = (prefix: string) => `${prefix}:${Date.now().toString(36)}-${(seq += 1)}`;

/** "Thêm nhanh calo": one serving with the typed numbers. */
export function quickTrayFood(name: string, nutrients: nutrition.Nutrients, labels: PortionLabels): TrayFood {
  return { key: nextKey('quick'), source: 'quick', name: name.slice(0, 120), per: nutrients, serving: defaultServing(labels) };
}

/** "Tạo món mới": the new My foods row when saved, otherwise a one-off food. */
export function customTrayFood(input: {
  name: string;
  serving: nutrition.ServingSize | null;
  nutrients: nutrition.Nutrients;
  saved?: SavedFood | null;
  labels: PortionLabels;
}): TrayFood {
  const serving = input.serving ?? defaultServing(input.labels);
  return {
    key: input.saved ? `mine:${input.saved.id}` : nextKey('custom'),
    source: input.saved ? 'mine' : 'custom',
    name: input.name.trim().slice(0, 120),
    per: input.nutrients,
    serving,
    savedFood: input.saved ? { id: input.saved.id, use_count: input.saved.use_count } : null,
  };
}

// ---------------------------------------------------------------------------------------------
// Search (all sources) and the no-query lists

export interface FoodResults {
  recent: TrayFood[];
  mine: TrayFood[];
  builtin: TrayFood[];
}

export const RESULT_LIMITS = { recent: 4, mine: 8, builtin: 40 } as const;

/**
 * One query over recent items, My foods and the database, best first within each group. A recent
 * item that is a saved food (same id or name) shows under My foods only.
 */
export function searchAllFoods(
  query: string,
  input: { saved: readonly SavedFood[]; recents: readonly RecentItem[]; labels: PortionLabels },
): FoodResults {
  const { saved, recents, labels } = input;
  const mineHits = nutrition.searchFoods(query, saved, (f) => ({ names: [savedFoodName(f)] }), { limit: RESULT_LIMITS.mine });
  const mineIds = new Set(mineHits.map((f) => f.id));
  const mineNames = new Set(mineHits.map((f) => nutrition.foldText(savedFoodName(f))));
  const recentHits = nutrition
    .searchFoods(query, recents, (r) => ({ names: [r.item.name] }), { limit: RESULT_LIMITS.recent + mineHits.length })
    .filter((r) => !(r.item.saved_food_id && mineIds.has(r.item.saved_food_id)) && !mineNames.has(nutrition.foldText(r.item.name)))
    .slice(0, RESULT_LIMITS.recent);
  return {
    recent: recentHits.map((r) => recentTrayFood(r.item, saved)),
    mine: mineHits.map((f) => savedTrayFood(f, labels)),
    builtin: nutrition
      .searchBuiltinFoods(query, { lang: labels.lang, limit: RESULT_LIMITS.builtin })
      .map((f) => builtinTrayFood(f, labels.lang)),
  };
}

/** Distinct recent items, newest first. */
export function recentFoods(meals: readonly MealWithItems[], saved: readonly SavedFood[], limit = 12): TrayFood[] {
  return recentItems(meals, limit).map((r) => recentTrayFood(r.item, saved));
}

/**
 * "Thường ăn": saved foods by use count (boosted for this meal) and items logged at least twice
 * recently, one entry per name (My foods first), most used first.
 */
export function frequentFoods(
  meals: readonly MealWithItems[],
  saved: readonly SavedFood[],
  slot: MealSlot,
  labels: PortionLabels,
  limit = 12,
): TrayFood[] {
  const out: { food: TrayFood; score: number; name: string }[] = [];
  const names = new Set<string>();
  for (const f of rankSavedFoods(saved, slot)) {
    if (f.use_count < 2) continue;
    const name = nutrition.foldText(savedFoodName(f));
    if (names.has(name)) continue;
    names.add(name);
    out.push({ food: savedTrayFood(f, labels), score: f.use_count + (f.usual_slot === slot ? 0.5 : 0), name });
  }
  for (const r of recentItems(meals, 80)) {
    if (r.times < 2) continue;
    const name = nutrition.foldText(r.item.name);
    if (names.has(name)) continue;
    names.add(name);
    out.push({ food: recentTrayFood(r.item, saved), score: r.times, name });
  }
  return out
    .sort((a, b) => b.score - a.score || a.name.localeCompare(b.name))
    .slice(0, limit)
    .map((x) => x.food);
}

/** My foods for this meal (ranked like the My foods screen). */
export function mineFoods(saved: readonly SavedFood[], slot: MealSlot, labels: PortionLabels, limit = 15): TrayFood[] {
  return rankSavedFoods(saved, slot)
    .slice(0, limit)
    .map((f) => savedTrayFood(f, labels));
}

/** Database foods of a category (browse). */
export function categoryFoods(category: nutrition.FoodCategory, lang: 'vi' | 'en'): TrayFood[] {
  return nutrition.foodsInCategory(category).map((f) => builtinTrayFood(f, lang));
}
