/**
 * Meal / My-foods operations behind screens 61–63 (NUT-05/06/08): undo by re-inserting the deleted
 * rows with their own ids, "save meal as My food", adding foods to a meal, ranking and recent items.
 * Pure builders + small async helpers that take the Supabase client (so tests can pass a fake).
 */
import { nutrition } from '@aurafit/core';
import type { Tables, TablesInsert } from '@aurafit/db';

import type { supabase } from '@/lib/supabase';

import type { MealSlot } from './analysis';
import { mealPhotoPaths } from './mealPhotos';
import { foldText } from './portion';

/** The app's typed Supabase client (tests pass a fake with the same calls). */
export type Client = typeof supabase;
type MealItemRow = Tables<'meal_items'>;
type MealRowWithItems = Tables<'meal_entries'> & { meal_items: MealItemRow[] };
type SavedFoodRow = Tables<'saved_foods'> & { saved_food_items: Tables<'saved_food_items'>[] };

const nutrientsOf = (n: nutrition.NutrientLike): nutrition.Nutrients => nutrition.roundNutrients(n);

// ---------------------------------------------------------------------------------------------
// Undo: re-create deleted rows with the same ids (old links such as /diary/meal/<id> keep working)

export function mealRestoreRows(meal: MealRowWithItems): {
  entry: TablesInsert<'meal_entries'>;
  items: TablesInsert<'meal_items'>[];
} {
  const { meal_items: items, updated_at: _updated, ...entry } = meal;
  return {
    entry,
    items: items.map((i) => ({ ...i, meal_entry_id: meal.id, user_id: meal.user_id })),
  };
}

export async function restoreMeal(client: Client, meal: MealRowWithItems): Promise<void> {
  const rows = mealRestoreRows(meal);
  const { error } = await client.from('meal_entries').insert(rows.entry);
  if (error) throw error;
  if (rows.items.length > 0) {
    const { error: itemsError } = await client.from('meal_items').insert(rows.items);
    if (itemsError) {
      await client.from('meal_entries').delete().eq('id', meal.id);
      throw itemsError;
    }
  }
}

/** Undo of "Xoá cả buổi": every entry, then every item, so a failure leaves nothing half restored. */
export async function restoreMeals(client: Client, meals: readonly MealRowWithItems[]): Promise<void> {
  const rows = meals.map(mealRestoreRows);
  if (rows.length === 0) return;
  const { error } = await client.from('meal_entries').insert(rows.map((r) => r.entry));
  if (error) throw error;
  const items = rows.flatMap((r) => r.items);
  if (items.length === 0) return;
  const { error: itemsError } = await client.from('meal_items').insert(items);
  if (itemsError) {
    await client.from('meal_entries').delete().in('id', meals.map((m) => m.id));
    throw itemsError;
  }
}

/** What deleting one item did, so it can be undone exactly. */
export interface DeleteItemResult {
  item: MealItemRow;
  meal: MealRowWithItems;
  /** It was the entry's last item, so the empty entry went with it. */
  mealDeleted: boolean;
}

/** An entry with no dish and no photo is only noise in the diary: remove it. Best effort. */
export async function deleteMealIfEmpty(client: Client, meal: MealRowWithItems): Promise<boolean> {
  if (mealPhotoPaths(meal).length > 0) return false;
  // Ask the server: a dish added elsewhere since must not go with it (items cascade).
  const { data, error } = await client.from('meal_items').select('id').eq('meal_entry_id', meal.id).limit(1);
  if (error || !data || data.length > 0) return false;
  const { error: delError } = await client.from('meal_entries').delete().eq('id', meal.id);
  return !delError;
}

/** Deletes one item of `meal`, and the entry too when nothing is left in it (NUT-25). */
export async function deleteMealItem(client: Client, meal: MealRowWithItems, itemId: string): Promise<DeleteItemResult> {
  const item = meal.meal_items.find((i) => i.id === itemId);
  if (!item) throw new Error('item_not_found');
  const { error } = await client.from('meal_items').delete().eq('id', itemId);
  if (error) throw error;
  const last = meal.meal_items.every((i) => i.id === itemId);
  return { item, meal, mealDeleted: last && (await deleteMealIfEmpty(client, meal)) };
}

export async function undoDeleteItem(client: Client, res: DeleteItemResult): Promise<void> {
  if (res.mealDeleted) return restoreMeal(client, { ...res.meal, meal_items: [res.item] });
  const { error } = await client.from('meal_items').insert({ ...res.item });
  if (error) throw error;
}

export function savedFoodRestoreRows(food: SavedFoodRow): {
  food: TablesInsert<'saved_foods'>;
  items: TablesInsert<'saved_food_items'>[];
} {
  const { saved_food_items: items, ...row } = food;
  return { food: row, items: items.map((i) => ({ ...i, saved_food_id: food.id })) };
}

export async function restoreSavedFood(client: Client, food: SavedFoodRow): Promise<void> {
  const rows = savedFoodRestoreRows(food);
  const { error } = await client.from('saved_foods').insert(rows.food);
  if (error) throw error;
  if (rows.items.length > 0) {
    const { error: itemsError } = await client.from('saved_food_items').insert(rows.items);
    if (itemsError) {
      await client.from('saved_foods').delete().eq('id', food.id);
      throw itemsError;
    }
  }
}

// ---------------------------------------------------------------------------------------------
// "Lưu thành Món của tôi" from a logged meal (NUT-05)

/** Default name: "Cơm gà xối mỡ + Canh cải" (≤ 120 characters). */
export function defaultFoodName(meal: Pick<MealRowWithItems, 'meal_items'>): string {
  const name = meal.meal_items
    .map((i) => i.name.trim())
    .filter(Boolean)
    .join(' + ');
  return name.length > 120 ? `${name.slice(0, 119)}…` : name;
}

/** A combo (≥ 2 items) or a single item with the meal's totals; counts as used once. */
export function savedFoodFromMeal(
  meal: MealRowWithItems,
  name: string,
): { food: TablesInsert<'saved_foods'>; items: Omit<TablesInsert<'saved_food_items'>, 'saved_food_id'>[] } {
  const combo = meal.meal_items.length > 1;
  return {
    food: {
      user_id: meal.user_id,
      name: (name.trim() || defaultFoodName(meal)).slice(0, 120),
      kind: combo ? 'combo' : 'item',
      usual_slot: meal.meal_slot as MealSlot,
      use_count: 1,
      last_used_at: meal.eaten_at,
      ...nutrition.sumNutrients(meal.meal_items),
    },
    items: combo
      ? meal.meal_items.map((i) => ({ name: i.name, quantity: i.quantity > 0 ? i.quantity : 1, ...nutrientsOf(i) }))
      : [],
  };
}

/** The saved food with this name (accent/case-insensitive), if any. */
export function findSavedByName<T extends { name: string }>(foods: readonly T[], name: string): T | undefined {
  const key = foldText(name.trim());
  return foods.find((f) => foldText(f.name.trim()) === key);
}

export async function insertSavedFood(client: Client, payload: ReturnType<typeof savedFoodFromMeal>): Promise<string> {
  const { data, error } = await client.from('saved_foods').insert(payload.food).select('id').single();
  if (error) throw error;
  if (payload.items.length > 0) {
    const { error: itemsError } = await client
      .from('saved_food_items')
      .insert(payload.items.map((i) => ({ ...i, saved_food_id: data.id })));
    if (itemsError) {
      await client.from('saved_foods').delete().eq('id', data.id);
      throw itemsError;
    }
  }
  return data.id;
}

// ---------------------------------------------------------------------------------------------
// Adding foods to a meal (My foods / recent, NUT-05/06)

export interface AddPart extends nutrition.Nutrients {
  name: string;
  portion_text: string | null;
  quantity: number;
  saved_food_id: string | null;
  barcode: string | null;
}

/** Items logged for a saved food at `portion` (a combo adds each of its items). */
export function partsFromSavedFood(food: SavedFoodRow, portion = 1): AddPart[] {
  const parts =
    food.kind === 'combo' && food.saved_food_items.length > 0
      ? food.saved_food_items.map((p) => ({ name: p.name, n: nutrition.scaleNutrients(p, portion) }))
      : [{ name: food.name, n: nutrition.scaleNutrients(food, portion) }];
  return parts.map((p) => ({
    name: p.name,
    portion_text: null,
    quantity: portion,
    ...p.n,
    saved_food_id: food.id,
    barcode: null,
  }));
}

/** A copy of an earlier item (recent list). */
export function partFromItem(item: MealItemRow): AddPart {
  return {
    name: item.name,
    portion_text: item.portion_text,
    quantity: item.quantity > 0 ? item.quantity : 1,
    ...nutrientsOf(item),
    saved_food_id: item.saved_food_id,
    barcode: item.barcode,
  };
}

export interface AddResult {
  mealId: string;
  itemIds: string[];
  /** The meal was created by this add (undo deletes it). */
  createdMeal: boolean;
  /** Saved food use counters before this add (undo puts them back). */
  previousUse: { id: string; use_count: number; last_used_at: string | null } | null;
}

/**
 * Adds parts to `mealId`, or creates a meal (slot, local date, `eatenAt` – default now) when there
 * is none yet, and counts the use of `food` (`use_count + 1`, `last_used_at = now`).
 */
export async function addPartsToMeal(
  client: Client,
  input: {
    userId: string;
    mealId: string | null;
    slot: MealSlot;
    localDate: string;
    source: 'library' | 'recent';
    parts: AddPart[];
    food?: Pick<SavedFoodRow, 'id' | 'use_count' | 'last_used_at'> | null;
    now?: Date;
    /** `eaten_at` of a created meal (a past day: that day at the slot's usual time). Default `now`. */
    eatenAt?: string;
  },
): Promise<AddResult> {
  const now = input.now ?? new Date();
  let mealId = input.mealId;
  let createdMeal = false;
  if (!mealId) {
    const { data, error } = await client
      .from('meal_entries')
      .insert({
        user_id: input.userId,
        meal_slot: input.slot,
        source: input.source,
        local_date: input.localDate,
        eaten_at: input.eatenAt ?? now.toISOString(),
      })
      .select('id')
      .single();
    if (error) throw error;
    mealId = data.id;
    createdMeal = true;
  }
  const { data: items, error: itemsError } = await client
    .from('meal_items')
    .insert(input.parts.map((p) => ({ ...p, meal_entry_id: mealId, user_id: input.userId })))
    .select('id');
  if (itemsError) {
    if (createdMeal) await client.from('meal_entries').delete().eq('id', mealId);
    throw itemsError;
  }
  let previousUse: AddResult['previousUse'] = null;
  if (input.food) {
    previousUse = { id: input.food.id, use_count: input.food.use_count, last_used_at: input.food.last_used_at };
    // Best effort: the meal is logged even if the counter update fails.
    await client
      .from('saved_foods')
      .update({ use_count: input.food.use_count + 1, last_used_at: now.toISOString() })
      .eq('id', input.food.id);
  }
  return { mealId, itemIds: (items ?? []).map((i) => i.id), createdMeal, previousUse };
}

export async function undoAdd(client: Client, res: AddResult): Promise<void> {
  if (res.createdMeal) {
    const { error } = await client.from('meal_entries').delete().eq('id', res.mealId);
    if (error) throw error;
  } else if (res.itemIds.length > 0) {
    const { error } = await client.from('meal_items').delete().in('id', res.itemIds);
    if (error) throw error;
  }
  if (res.previousUse) {
    await client
      .from('saved_foods')
      .update({ use_count: res.previousUse.use_count, last_used_at: res.previousUse.last_used_at })
      .eq('id', res.previousUse.id);
  }
}

// ---------------------------------------------------------------------------------------------
// Lists

/**
 * My foods order (NUT-05): use count, boosted for foods usually eaten in this slot and lowered for
 * foods that belong to another slot ("Cà phê sữa đá" first in the morning, not at dinner).
 */
export function rankSavedFoods<T extends Pick<SavedFoodRow, 'use_count' | 'usual_slot' | 'last_used_at' | 'name'>>(
  foods: readonly T[],
  slot: MealSlot,
): T[] {
  const weight = (f: T) => (f.usual_slot === slot ? 1.5 : f.usual_slot == null ? 1 : 0.4);
  const score = (f: T) => (f.use_count + 1) * weight(f);
  const last = (f: T) => (f.last_used_at ? Date.parse(f.last_used_at) || 0 : 0);
  return [...foods].sort((a, b) => score(b) - score(a) || last(b) - last(a) || a.name.localeCompare(b.name));
}

export interface RecentItem {
  item: MealItemRow;
  meal: Pick<MealRowWithItems, 'id' | 'eaten_at' | 'local_date' | 'meal_slot' | 'source'>;
  /** How often an item with this name was logged in the window. */
  times: number;
}

/** Latest item per name (accent-insensitive), newest first, from meals sorted in any order. */
export function recentItems(meals: readonly MealRowWithItems[], limit = 40): RecentItem[] {
  const sorted = [...meals].sort((a, b) => Date.parse(b.eaten_at) - Date.parse(a.eaten_at));
  const byName = new Map<string, RecentItem>();
  for (const meal of sorted) {
    for (const item of meal.meal_items) {
      const key = foldText(item.name.trim());
      const hit = byName.get(key);
      if (hit) hit.times += 1;
      else
        byName.set(key, {
          item,
          meal: {
            id: meal.id,
            eaten_at: meal.eaten_at,
            local_date: meal.local_date,
            meal_slot: meal.meal_slot,
            source: meal.source,
          },
          times: 1,
        });
    }
  }
  return [...byName.values()].slice(0, limit);
}

/** The latest earlier meal in `slot` ("Như bữa tối hôm qua"), not from `today`. */
export function lastMealInSlot(
  meals: readonly MealRowWithItems[],
  slot: MealSlot,
  today: string,
): MealRowWithItems | null {
  const sorted = [...meals].sort((a, b) => Date.parse(b.eaten_at) - Date.parse(a.eaten_at));
  return sorted.find((m) => m.meal_slot === slot && m.local_date !== today && m.meal_items.length > 0) ?? null;
}

// ---------------------------------------------------------------------------------------------
// Move a logged item to another meal of the same day (drag on Today's "Bữa ăn" card, NUT-22)

/** What a move did, so it can be undone exactly. */
export interface MoveResult {
  itemId: string;
  /** The meal the item left; `fromDeleted` = it had nothing else left and was removed. */
  from: Tables<'meal_entries'>;
  fromDeleted: boolean;
  toMealId: string;
  /** The target slot had no meal that day, so one was created for the item. */
  toCreated: boolean;
}

/**
 * Where an item would go: the meal holding it, the item, and the earliest meal of `toSlot` that
 * day (null = a new meal is needed). Null when the item is unknown or already in `toSlot`.
 */
export function moveTargetOf<M extends MealRowWithItems>(
  meals: readonly M[],
  itemId: string,
  toSlot: MealSlot,
): { from: M; item: MealItemRow; toMealId: string | null } | null {
  const from = meals.find((m) => m.meal_items.some((i) => i.id === itemId));
  const item = from?.meal_items.find((i) => i.id === itemId);
  if (!from || !item || from.meal_slot === toSlot) return null;
  const to = [...meals]
    .filter((m) => m.meal_slot === toSlot && m.local_date === from.local_date)
    .sort((a, b) => Date.parse(a.eaten_at) - Date.parse(b.eaten_at))[0];
  return { from, item, toMealId: to?.id ?? null };
}

/** `eaten_at` of a meal created by a move: the day at the slot's usual time, never later than `now`. */
export function movedMealEatenAt(usualAt: string, now: Date): string {
  return Date.parse(usualAt) > now.getTime() ? now.toISOString() : usualAt;
}

/**
 * Moves one item to `toSlot` on its meal's day: into `toMealId` (the slot's first meal) or into a
 * new meal at `eatenAt`. A meal left empty is removed unless it keeps a photo, so the diary shows
 * no empty slot. The numbers do not change – only which meal holds them.
 */
export async function moveMealItem(
  client: Client,
  input: {
    itemId: string;
    from: Tables<'meal_entries'> & { meal_items: readonly Pick<MealItemRow, 'id'>[] };
    toSlot: MealSlot;
    toMealId: string | null;
    eatenAt: string;
  },
): Promise<MoveResult> {
  const { meal_items: siblings, ...from } = input.from;
  let toMealId = input.toMealId;
  let toCreated = false;
  if (!toMealId) {
    const { data, error } = await client
      .from('meal_entries')
      .insert({
        user_id: from.user_id,
        meal_slot: input.toSlot,
        source: from.source,
        local_date: from.local_date,
        eaten_at: input.eatenAt,
      })
      .select('id')
      .single();
    if (error) throw error;
    toMealId = data.id;
    toCreated = true;
  }
  const { error } = await client.from('meal_items').update({ meal_entry_id: toMealId }).eq('id', input.itemId);
  if (error) {
    if (toCreated) await client.from('meal_entries').delete().eq('id', toMealId);
    throw error;
  }
  let fromDeleted = false;
  if (!siblings.some((i) => i.id !== input.itemId) && !from.photo_path) {
    // Best effort: an empty meal left behind is only cosmetic.
    const { error: delError } = await client.from('meal_entries').delete().eq('id', from.id);
    fromDeleted = !delError;
  }
  return { itemId: input.itemId, from, fromDeleted, toMealId, toCreated };
}

/** Puts the item back where it was (re-creating its meal with the same id when the move removed it). */
export async function undoMove(client: Client, res: MoveResult): Promise<void> {
  if (res.fromDeleted) {
    const { updated_at: _updated, ...entry } = res.from;
    const { error } = await client.from('meal_entries').insert(entry);
    if (error) throw error;
  }
  const { error } = await client.from('meal_items').update({ meal_entry_id: res.from.id }).eq('id', res.itemId);
  if (error) throw error;
  if (res.toCreated) {
    // Only when still empty: something added to it since must not go with it (items cascade).
    const { data } = await client.from('meal_items').select('id').eq('meal_entry_id', res.toMealId).limit(1);
    if (data && data.length === 0) await client.from('meal_entries').delete().eq('id', res.toMealId);
  }
}
