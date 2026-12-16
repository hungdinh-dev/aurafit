/**
 * Filters of the "Thêm món" sheet: nutrient ranges per serving (the "Lọc theo dinh dưỡng" sheet),
 * quick tags ("Giàu đạm", "Ít calo", "Nhiều xơ") and a food group. Pure helpers; the state lives
 * in the sheet and is dropped when it closes. No glycemic index: the database has no GI data.
 *
 * Every number is ONE serving as the tray adds it (`defaultItem`): a database food's serving, the
 * portion of a recent item as it was logged, a combo's parts added up.
 */
import { nutrition } from '@aurafit/core';

import { builtinTrayFood } from './foodSources';
import { categoryOfBuiltin, type FoodCategory } from './foodVisual';
import { defaultItem, itemExtras, itemNutrients, type TrayFood } from './tray';

// ---------------------------------------------------------------------------------------------
// Nutrient ranges

export type NutrientFilterKey = 'kcal' | 'protein_g' | 'carb_g' | 'fat_g' | 'sat_fat_g' | 'fiber_g';

/** Rows of the filter sheet, in order. */
export const NUTRIENT_FILTER_KEYS: readonly NutrientFilterKey[] = ['kcal', 'protein_g', 'carb_g', 'fat_g', 'sat_fat_g', 'fiber_g'];

export interface NutrientFilterDef {
  min: number;
  /** Upper end of the slider; a range that reaches it has no upper limit ("1200+ kcal"). */
  max: number;
  step: number;
  unit: 'kcal' | 'g';
}

export const NUTRIENT_FILTERS: Readonly<Record<NutrientFilterKey, NutrientFilterDef>> = {
  kcal: { min: 0, max: 1200, step: 10, unit: 'kcal' },
  protein_g: { min: 0, max: 80, step: 1, unit: 'g' },
  carb_g: { min: 0, max: 150, step: 1, unit: 'g' },
  fat_g: { min: 0, max: 60, step: 1, unit: 'g' },
  sat_fat_g: { min: 0, max: 20, step: 0.5, unit: 'g' },
  fiber_g: { min: 0, max: 20, step: 0.5, unit: 'g' },
};

export interface RangeFilter {
  on: boolean;
  low: number;
  high: number;
}

// ---------------------------------------------------------------------------------------------
// Quick tags

export type FoodTag = 'highProtein' | 'lowCalorie' | 'highFiber';

/** Tag order on cards (the first match is the card's pill) and in the chip row. */
export const FOOD_TAGS: readonly FoodTag[] = ['highProtein', 'lowCalorie', 'highFiber'];

/** "Giàu đạm": at least this much protein per serving… */
export const HIGH_PROTEIN_MIN_G = 15;
/** …and at least this share of the serving's energy from protein (4 kcal per gram). */
export const HIGH_PROTEIN_MIN_ENERGY_SHARE = 0.25;
/** "Ít calo": at most this many kcal per serving. */
export const LOW_CALORIE_MAX_KCAL = 150;
/** "Nhiều xơ": at least this much fiber per serving. */
export const HIGH_FIBER_MIN_G = 5;

const KCAL_PER_G_PROTEIN = 4;
/** Rounding noise allowed at a boundary (values are stored to 0.1 g). */
const EPS = 1e-9;

// ---------------------------------------------------------------------------------------------
// State

export interface FoodFilters {
  ranges: Readonly<Record<NutrientFilterKey, RangeFilter>>;
  tags: readonly FoodTag[];
  /** Food group of the built-in database (null = all). */
  category: FoodCategory | null;
}

/** Nothing on; every range spans its whole slider. */
export function defaultFilters(): FoodFilters {
  const ranges = {} as Record<NutrientFilterKey, RangeFilter>;
  for (const key of NUTRIENT_FILTER_KEYS) ranges[key] = { on: false, low: NUTRIENT_FILTERS[key].min, high: NUTRIENT_FILTERS[key].max };
  return { ranges, tags: [], category: null };
}

/** Ranges that are on (the "Dinh dưỡng" chip). */
export function nutrientFilterCount(filters: FoodFilters): number {
  return NUTRIENT_FILTER_KEYS.filter((key) => filters.ranges[key].on).length;
}

/** Everything that narrows the list: ranges that are on, quick tags and the food group. */
export function activeFilterCount(filters: FoodFilters): number {
  return nutrientFilterCount(filters) + filters.tags.length + (filters.category ? 1 : 0);
}

/** Turns a row on or off; it keeps its last range either way. */
export function withRangeOn(filters: FoodFilters, key: NutrientFilterKey, on: boolean): FoodFilters {
  return { ...filters, ranges: { ...filters.ranges, [key]: { ...filters.ranges[key], on } } };
}

/** A new range for a row (clamped to its slider, low ≤ high); moving a slider turns its row on. */
export function withRange(filters: FoodFilters, key: NutrientFilterKey, low: number, high: number): FoodFilters {
  const def = NUTRIENT_FILTERS[key];
  const lo = Math.min(def.max, Math.max(def.min, Math.min(low, high)));
  const hi = Math.min(def.max, Math.max(def.min, Math.max(low, high)));
  return { ...filters, ranges: { ...filters.ranges, [key]: { on: true, low: lo, high: hi } } };
}

export function withTagToggled(filters: FoodFilters, tag: FoodTag): FoodFilters {
  const tags = filters.tags.includes(tag) ? filters.tags.filter((t) => t !== tag) : FOOD_TAGS.filter((t) => t === tag || filters.tags.includes(t));
  return { ...filters, tags };
}

export function withCategory(filters: FoodFilters, category: FoodCategory | null): FoodFilters {
  return { ...filters, category };
}

/** True when the range has an upper limit (its high end is below the slider's end). */
export function hasUpperLimit(key: NutrientFilterKey, high: number): boolean {
  return high < NUTRIENT_FILTERS[key].max - EPS;
}

// ---------------------------------------------------------------------------------------------
// Matching

/** One serving's numbers; `sat_fat_g` null = unknown. */
export type ServingValues = Record<Exclude<NutrientFilterKey, 'sat_fat_g'>, number> & { sat_fat_g: number | null };

export function servingValues(food: TrayFood): ServingValues {
  const item = defaultItem(food);
  const n = itemNutrients(item);
  return {
    kcal: n.kcal,
    protein_g: n.protein_g,
    carb_g: n.carb_g,
    fat_g: n.fat_g,
    fiber_g: n.fiber_g,
    sat_fat_g: itemExtras(item).sat_fat_g,
  };
}

/** Food group of a food: database foods and recent items picked from the database; else null. */
export function foodCategory(food: TrayFood): FoodCategory | null {
  return categoryOfBuiltin(food.builtinId);
}

function tagsOf(v: ServingValues): FoodTag[] {
  const tags: FoodTag[] = [];
  if (v.protein_g >= HIGH_PROTEIN_MIN_G - EPS && v.protein_g * KCAL_PER_G_PROTEIN >= HIGH_PROTEIN_MIN_ENERGY_SHARE * v.kcal - EPS) {
    tags.push('highProtein');
  }
  if (v.kcal <= LOW_CALORIE_MAX_KCAL + EPS) tags.push('lowCalorie');
  if (v.fiber_g >= HIGH_FIBER_MIN_G - EPS) tags.push('highFiber');
  return tags;
}

/**
 * Tags of a food, in `FOOD_TAGS` order: high protein = ≥ 15 g protein and ≥ 25 % of its kcal from
 * protein; low calorie = ≤ 150 kcal; high fiber = ≥ 5 g fiber (all per serving, inclusive).
 */
export function foodTags(food: TrayFood): FoodTag[] {
  return tagsOf(servingValues(food));
}

function inRange(key: NutrientFilterKey, range: RangeFilter, value: number): boolean {
  if (value < range.low - EPS) return false;
  return !hasUpperLimit(key, range.high) || value <= range.high + EPS;
}

/**
 * True when the food passes every active filter: each range that is on (bounds inclusive; a range
 * reaching the slider's end has no upper limit; unknown saturated fat fails while that row is on),
 * every selected tag, and the food group (foods without a known group fail while one is picked).
 */
export function matchesFilters(food: TrayFood, filters: FoodFilters): boolean {
  if (filters.category && foodCategory(food) !== filters.category) return false;
  const anyRange = NUTRIENT_FILTER_KEYS.some((key) => filters.ranges[key].on);
  if (!anyRange && filters.tags.length === 0) return true;
  const v = servingValues(food);
  for (const key of NUTRIENT_FILTER_KEYS) {
    const range = filters.ranges[key];
    if (!range.on) continue;
    if (food.missing?.includes(key)) return false;
    const value = v[key];
    if (value == null || !inRange(key, range, value)) return false;
  }
  if (filters.tags.length > 0) {
    const tags = tagsOf(v);
    if (!filters.tags.every((t) => tags.includes(t))) return false;
  }
  return true;
}

// ---------------------------------------------------------------------------------------------
// "Khám phá"

/** The whole built-in database, in its order (grouped by food group). */
export function exploreFoods(lang: 'vi' | 'en'): TrayFood[] {
  return nutrition.FOOD_DB.map((f) => builtinTrayFood(f, lang));
}
