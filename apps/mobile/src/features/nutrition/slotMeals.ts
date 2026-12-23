/**
 * One meal slot of a day as the user sees it (NUT-25, canvas 61d): every add stores its own
 * `meal_entries` row (own time, photos, source), and the slot page shows all of them as one meal.
 * Pure helpers, unit tested.
 */
import type { Tables } from '@aurafit/db';

import { asMealSlot, type MealSlot } from './analysis';
import { MAX_MEAL_PHOTOS, mealPhotoPaths } from './mealPhotos';

type MealItemRow = Tables<'meal_items'>;
type MealRow = Tables<'meal_entries'> & { meal_items: MealItemRow[] };

/** The day's entries of `slot`, in eating order (unknown slots count as snack, like Today). */
export function mealsInSlot<M extends Pick<MealRow, 'meal_slot' | 'eaten_at'>>(meals: readonly M[] | null | undefined, slot: MealSlot): M[] {
  return (meals ?? [])
    .filter((m) => asMealSlot(m.meal_slot) === slot)
    .sort((a, b) => Date.parse(a.eaten_at) - Date.parse(b.eaten_at));
}

/** Every dish of the entries, each with the entry that holds it. */
export function slotItems<M extends MealRow>(entries: readonly M[]): { item: MealItemRow; meal: M }[] {
  return entries.flatMap((meal) => meal.meal_items.map((item) => ({ item, meal })));
}

/** Photos of the entries; `isCover` = the cover of its own entry (what the diary row shows). */
export function slotPhotos<M extends MealRow>(entries: readonly M[]): { meal: M; path: string; isCover: boolean }[] {
  return entries.flatMap((meal) => mealPhotoPaths(meal).map((path) => ({ meal, path, isCover: path === meal.photo_path })));
}

/**
 * Entry a new photo goes to: the first one that already has photos, else the first one. Null when
 * the slot is empty or already shows the maximum.
 */
export function photoTarget<M extends MealRow>(entries: readonly M[]): M | null {
  if (slotPhotos(entries).length >= MAX_MEAL_PHOTOS) return null;
  return entries.find((m) => mealPhotoPaths(m).length > 0) ?? entries[0] ?? null;
}

/** First and last `eaten_at` of the entries that hold dishes; null without dishes. */
export function slotTimeRange(entries: readonly Pick<MealRow, 'eaten_at' | 'meal_items'>[]): { first: string; last: string } | null {
  const times = entries
    .filter((m) => m.meal_items.length > 0)
    .map((m) => m.eaten_at)
    .sort((a, b) => Date.parse(a) - Date.parse(b));
  const first = times[0];
  const last = times[times.length - 1];
  return first && last ? { first, last } : null;
}

/** The whole slot as one meal (save as My food, repeat): the latest entry with every dish. */
export function mergeMeals<M extends MealRow>(entries: readonly M[]): M | null {
  const last = entries[entries.length - 1];
  return last ? { ...last, meal_items: slotItems(entries).map((r) => r.item) } : null;
}

/** What a slot still holds once `itemId` is gone (the delete question says it). */
export function leftWithout(entries: readonly MealRow[], itemId: string): { count: number; kcal: number } {
  const rest = slotItems(entries).filter((r) => r.item.id !== itemId);
  return { count: rest.length, kcal: rest.reduce((s, r) => s + r.item.kcal, 0) };
}
