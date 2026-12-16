/**
 * The add-food tray (multi-add basket, like MyFitnessPal's multi-add / MacroFactor's basket):
 * foods picked in the "Thêm món" sheet – built-in database, My foods, recent items, quick add –
 * collect here with their portions and are saved together as ONE meal (`useSaveMeal`, source
 * `library`). Pure helpers + a small zustand store (session memory, survives closing the sheet).
 */
import { nutrition } from '@aurafit/core';
import { create } from 'zustand';

import type { ComputedItem, MealSlot } from './analysis';
import { builtinMark } from './itemEdit';
import { amountFor, portionRef, portionTextFor, storableFactor, type PortionUnit } from './portion';

export type TraySource = 'builtin' | 'mine' | 'recent' | 'quick' | 'custom';

/** Something that can be added: one serving's nutrients and how to describe an amount of it. */
export interface TrayFood {
  /** Unique per food: `db:<id>`, `mine:<uuid>`, `recent:<folded name>`, `quick:<n>`, `custom:<n>`. */
  key: string;
  source: TraySource;
  name: string;
  /** Nutrients of ONE serving (factor 1). Combos: the totals of `parts`. */
  per: nutrition.Nutrients;
  /** Saturated fat / cholesterol / caffeine / alcohol of one serving (null = unknown; missing = all unknown). */
  perExtras?: nutrition.ExtraNutrients;
  /** Serving of a database / custom / saved food; null for a recent item (see `logged`). */
  serving: nutrition.ServingSize | null;
  /** A recent item: one "serving" = the portion as it was logged (text + quantity). */
  logged?: { portionText: string | null; quantity: number } | null;
  /** Combo of My foods: saved as one meal item per part. */
  parts?: readonly { name: string; per: nutrition.Nutrients; perExtras?: nutrition.ExtraNutrients }[] | null;
  /** My foods row whose use is counted when the meal is saved. */
  savedFood?: { id: string; use_count: number } | null;
  barcode?: string | null;
  /** Built-in database id (marks the item as an estimate). */
  builtinId?: string | null;
  missing?: readonly string[];
  /** Water in grams of one serving, when the source gives it (VDD foods per 100 g). */
  water_g?: number | null;
  /** Viện Dinh dưỡng dish: region, whether `serving.grams` is AuraFit's estimate, the same food per 100 g. */
  vdd?: { region: VddRegion | null; estimated: boolean; per100: TrayFood | null } | null;
}

/** Region code in a Viện Dinh dưỡng dish code (VPF-…, SFF-…, HAN-…, HAP-…). */
export type VddRegion = 'VPF' | 'SFF' | 'HAN' | 'HAP';

/** `serving`: `amount` servings · `gram`: `amount` grams (ml for drinks). */
export type TrayMode = 'serving' | 'gram';

export interface TrayItem {
  food: TrayFood;
  mode: TrayMode;
  amount: number;
}

/** Language-dependent bits the portion text needs (from `useItemLabels` + the app language). */
export interface PortionLabels {
  lang: 'vi' | 'en';
  decimal: string;
  unitLabel: (unit: PortionUnit, amount: number) => string;
}

export const MIN_SERVINGS = 0.1;
export const MAX_SERVINGS = 20;
export const MIN_GRAMS = 1;
export const MAX_GRAMS = 3000;

const isCombo = (food: TrayFood) => (food.parts?.length ?? 0) > 0;

/** Weight of one serving in grams (ml), or null when unknown (combos, "1 phần"). */
export function gramsPerServing(food: TrayFood): number | null {
  if (isCombo(food)) return null;
  if (food.serving) return food.serving.grams != null && food.serving.grams > 0 ? food.serving.grams : null;
  if (food.logged) {
    const ref = portionRef(food.logged.portionText, { quantity: food.logged.quantity });
    return ref.grams != null && ref.grams > 0 ? ref.grams * food.logged.quantity : null;
  }
  return null;
}

export function isLiquid(food: TrayFood): boolean {
  if (food.serving) return !!food.serving.liquid;
  return /\d\s*ml\b/i.test(food.logged?.portionText ?? '');
}

/** "100 g" servings are only entered as a weight. */
export function isWeightOnly(food: TrayFood): boolean {
  return !!food.serving && nutrition.isWeightServing(food.serving) && gramsPerServing(food) != null;
}

/** The amount can also be entered in grams. */
export function canUseGrams(food: TrayFood): boolean {
  return gramsPerServing(food) != null;
}

/** One serving of `food` (a weight for "100 g" foods). */
export function defaultItem(food: TrayFood): TrayItem {
  if (isWeightOnly(food)) return { food, mode: 'gram', amount: gramsPerServing(food)! };
  return { food, mode: 'serving', amount: 1 };
}

/** `servings` servings of `food`, in the food's usual mode (grams for "100 g" foods). */
export function itemWithServings(food: TrayFood, servings: number): TrayItem {
  return convertMode({ food, mode: 'serving', amount: servings }, defaultItem(food).mode);
}

/** Servings (portion factor relative to one serving) of an item. */
export function servingsOf(item: Pick<TrayItem, 'food' | 'mode' | 'amount'>): number {
  if (item.mode === 'serving') return item.amount;
  const g = gramsPerServing(item.food);
  return g ? item.amount / g : 1;
}

/** Same amount of food in the other mode (switching serving ↔ gram keeps the food the same). */
export function convertMode(item: TrayItem, mode: TrayMode): TrayItem {
  if (item.mode === mode) return item;
  const g = gramsPerServing(item.food);
  if (!g) return { ...item, mode: 'serving', amount: servingsOf(item) };
  const servings = servingsOf(item);
  return mode === 'gram'
    ? { ...item, mode, amount: Math.round(servings * g) }
    : { ...item, mode, amount: Math.round(servings * 100) / 100 };
}

/**
 * Nutrients of an item (rounded to storage precision). The portion editor keeps `amount` NaN while
 * its field is empty or unparseable ("", "1,2,3"): that previews as zero, since `scaleNutrients`
 * throws on a non-finite factor and the throw took the whole sheet down mid-edit.
 */
export function itemNutrients(item: Pick<TrayItem, 'food' | 'mode' | 'amount'>): nutrition.Nutrients {
  const servings = servingsOf(item);
  const f = Number.isFinite(servings) ? Math.max(0, servings) : 0;
  if (isCombo(item.food)) return nutrition.sumNutrients(item.food.parts!.map((p) => nutrition.scaleNutrients(p.per, f)));
  return nutrition.scaleNutrients(item.food.per, f);
}

/** Extras of a tray item (same factor as `itemNutrients`). */
export function itemExtras(item: Pick<TrayItem, 'food' | 'mode' | 'amount'>): nutrition.ExtraNutrients {
  const servings = servingsOf(item);
  const f = Number.isFinite(servings) ? Math.max(0, servings) : 0;
  if (isCombo(item.food)) {
    return nutrition.sumExtrasStrict(
      item.food.parts!.map((p) => nutrition.scaleExtras(p.perExtras ?? nutrition.unknownExtras(), f)),
    );
  }
  return nutrition.scaleExtras(item.food.perExtras ?? nutrition.unknownExtras(), f);
}

export function trayTotals(items: readonly TrayItem[]): nutrition.Nutrients {
  return nutrition.sumNutrients(items.map(itemNutrients));
}

/** `meal_items.quantity`: servings, relative to the logged portion's reference for recent items. */
export function quantityOf(item: TrayItem): number {
  const base = item.food.logged?.quantity ?? 1;
  return storableFactor(base * servingsOf(item));
}

/** Portion text stored with the item: "1½ tô (≈ 825 g)", "200 g", "1 tô vừa (~550 g)". */
export function portionTextOf(item: TrayItem, labels: PortionLabels): string | null {
  const { food } = item;
  if (isCombo(food)) return null;
  if (item.mode === 'gram') return nutrition.weightText(item.amount, isLiquid(food));
  if (food.serving) return nutrition.servingText(food.serving, item.amount, labels);
  if (!food.logged) return null;
  if (Math.abs(item.amount - 1) < 1e-9) return food.logged.portionText;
  // Same rewording as the item editor: "1½ đĩa (≈ 570 g)".
  const ref = portionRef(food.logged.portionText, { quantity: food.logged.quantity });
  const factor = food.logged.quantity * item.amount;
  return portionTextFor(ref.unit, amountFor(ref.unit, factor, ref), ref, labels.unitLabel, labels.decimal);
}

/** Text of one serving for list rows: "1 tô (≈ 550 g)", "100 g", "1 phần". */
export function servingRefText(food: TrayFood, labels: PortionLabels): string | null {
  return portionTextOf(defaultItem(food), labels);
}

/** How many servings of `key` are in the tray (0 when none) – the count on a row's "+". */
export function countInTray(items: readonly TrayItem[], key: string): number {
  const item = items.find((i) => i.food.key === key);
  return item ? Math.round(servingsOf(item) * 10) / 10 : 0;
}

/** Adds one serving: increments the food's item if it is already in the tray. */
export function addServing(items: readonly TrayItem[], food: TrayFood): TrayItem[] {
  const index = items.findIndex((i) => i.food.key === food.key);
  if (index < 0) return [...items, defaultItem(food)];
  const current = items[index]!;
  const step = current.mode === 'gram' ? (gramsPerServing(food) ?? 100) : 1;
  const max = current.mode === 'gram' ? MAX_GRAMS : MAX_SERVINGS;
  const next: TrayItem = { ...current, food, amount: Math.min(max, current.amount + step) };
  return items.map((it, i) => (i === index ? next : it));
}

/** Puts an item (new or edited) in the tray, replacing the same food. */
export function upsertItem(items: readonly TrayItem[], item: TrayItem): TrayItem[] {
  const index = items.findIndex((i) => i.food.key === item.food.key);
  return index < 0 ? [...items, item] : items.map((it, i) => (i === index ? item : it));
}

export function removeItem(items: readonly TrayItem[], key: string): TrayItem[] {
  return items.filter((i) => i.food.key !== key);
}

/** True when the amount can be saved. */
export function isValidAmount(mode: TrayMode, amount: number): boolean {
  if (!Number.isFinite(amount)) return false;
  return mode === 'gram' ? amount >= MIN_GRAMS && amount <= MAX_GRAMS : amount >= MIN_SERVINGS && amount <= MAX_SERVINGS;
}

/** The tray as meal items for `useSaveMeal` (a combo becomes one item per part). */
export function trayToMealItems(items: readonly TrayItem[], labels: PortionLabels): ComputedItem[] {
  return items.flatMap((item): ComputedItem[] => {
    const { food } = item;
    const quantity = quantityOf(item);
    const clarifications = food.builtinId ? [builtinMark(food.builtinId)] : [];
    if (food.missing?.length) {
      clarifications.push({ ...builtinMark(food.missing.join(',')), questionId: 'food.missing' });
    }
    const base = {
      confidence: null,
      barcode: food.barcode ?? null,
      savedFoodId: food.savedFood?.id ?? null,
      quantity,
      clarifications,
    };
    if (isCombo(food)) {
      const f = servingsOf(item);
      return food.parts!.map((p) => {
        const n = nutrition.scaleNutrients(p.per, f);
        const x = nutrition.scaleExtras(p.perExtras ?? nutrition.unknownExtras(), f);
        return { ...base, name: p.name.slice(0, 120), portionText: null, nutrients: n, final: n, extras: x, finalExtras: x };
      });
    }
    const n = itemNutrients(item);
    const x = itemExtras(item);
    const g = gramsPerServing(food);
    return [
      {
        ...base,
        name: food.name.slice(0, 120),
        portionText: portionTextOf(item, labels),
        nutrients: n,
        final: n,
        extras: x,
        finalExtras: x,
        grams: g != null ? Math.round(servingsOf(item) * g) : null,
      },
    ];
  });
}

/** My foods rows used by the tray (their use is counted once per save). */
export function usedSavedFoods(items: readonly TrayItem[]): { id: string; use_count: number }[] {
  const seen = new Map<string, { id: string; use_count: number }>();
  for (const i of items) if (i.food.savedFood && !seen.has(i.food.savedFood.id)) seen.set(i.food.savedFood.id, i.food.savedFood);
  return [...seen.values()];
}

// ---------------------------------------------------------------------------------------------
// Store

type TrayStore = {
  items: TrayItem[];
  /** Meal slot chosen while filling the tray (null = by time of day). */
  slot: MealSlot | null;
  /** Local date the tray was filled on – a tray left from another day is dropped. */
  day: string | null;
  addServing: (food: TrayFood, day: string) => void;
  put: (item: TrayItem, day: string) => void;
  remove: (key: string) => void;
  setSlot: (slot: MealSlot) => void;
  clear: () => void;
};

export const useFoodTray = create<TrayStore>((set, get) => ({
  items: [],
  slot: null,
  day: null,
  addServing: (food, day) => set({ items: addServing(get().items, food), day }),
  put: (item, day) => set({ items: upsertItem(get().items, item), day }),
  remove: (key) => set({ items: removeItem(get().items, key) }),
  setSlot: (slot) => set({ slot }),
  clear: () => set({ items: [], slot: null, day: null }),
}));
