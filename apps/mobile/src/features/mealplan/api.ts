import { nutrition, time } from '@aurafit/core';
import type { Tables, TablesInsert } from '@aurafit/db';
import { useMutation, useQuery, useQueryClient, type QueryClient } from '@tanstack/react-query';

import { localToday } from '@/features/coach/lib/clock';
import { toJson, toJsonValue } from '@/features/coach/lib/json';
import { useCurrentTargets } from '@/features/nutrition/api';
import { builtinMark } from '@/features/nutrition/itemEdit';
import { mealTimeFields } from '@/features/nutrition/logDate';
import { useAuth } from '@/lib/auth';
import { deviceTimeZone } from '@/lib/locale';
import { assertSupabase, isSupabaseConfigured, supabase } from '@/lib/supabase';

/**
 * Meal plan data (PLN-01…05): `meal_plans` (one per week), `meal_plan_items`, and the shopping
 * list marks `meal_plan_grocery_checks`. Plans are generated on device by `nutrition.generateMealPlan`;
 * "Đã ăn" logs the dish into the diary (`meal_entries` / `meal_items`, source `library`) and keeps
 * the link so it can be undone.
 */

export type PlanRow = Tables<'meal_plans'>;
export type PlanItemRow = Tables<'meal_plan_items'>;
export type GroceryCheckRow = Tables<'meal_plan_grocery_checks'>;

export type MealPlanItem = nutrition.PlanItem & {
  id: string;
  position: number;
  eatenMealId: string | null;
  eatenItemId: string | null;
};

export type MealPlanData = {
  plan: PlanRow;
  settings: nutrition.MealPlanSettings;
  items: MealPlanItem[];
};

export const mealPlanKeys = {
  all: ['mealplan'] as const,
  week: (uid: string, weekStart: string) => ['mealplan', 'week', uid, weekStart] as const,
  grocery: (uid: string, planId: string) => ['mealplan', 'grocery', uid, planId] as const,
};

const SLOT_ORDER = new Map(nutrition.PLAN_SLOTS.map((s, i) => [s, i]));

function toItem(row: PlanItemRow): MealPlanItem {
  return {
    id: row.id,
    date: row.local_date,
    slot: nutrition.PLAN_SLOTS.includes(row.slot as nutrition.MealSlot) ? (row.slot as nutrition.MealSlot) : 'snack',
    ref: { kind: row.dish_kind === 'recipe' ? 'recipe' : 'food', id: row.dish_id },
    servings: Number(row.servings),
    locked: row.locked,
    eaten: row.eaten_meal_id != null,
    position: row.position,
    eatenMealId: row.eaten_meal_id,
    eatenItemId: row.eaten_item_id,
  };
}

export function sortItems<T extends Pick<MealPlanItem, 'date' | 'slot' | 'position'>>(items: readonly T[]): T[] {
  return items
    .slice()
    .sort(
      (a, b) =>
        a.date.localeCompare(b.date) ||
        (SLOT_ORDER.get(a.slot) ?? 9) - (SLOT_ORDER.get(b.slot) ?? 9) ||
        a.position - b.position,
    );
}

/** Monday of the week containing `day` (default today). */
export function weekStartOf(day: string = localToday()): string {
  return time.startOfWeek(day);
}

async function fetchPlan(userId: string, weekStart: string): Promise<MealPlanData | null> {
  assertSupabase();
  const { data: plan, error } = await supabase
    .from('meal_plans')
    .select('*')
    .eq('user_id', userId)
    .eq('week_start', weekStart)
    .maybeSingle();
  if (error) throw error;
  if (!plan) return null;
  const { data: rows, error: e2 } = await supabase.from('meal_plan_items').select('*').eq('plan_id', plan.id);
  if (e2) throw e2;
  return {
    plan,
    settings: nutrition.normalizeMealPlanSettings(plan.settings),
    items: sortItems((rows ?? []).map(toItem)),
  };
}

/** The plan of the week starting `weekStart` (null = none yet). */
export function useMealPlan(weekStart: string, enabled = true) {
  const { user } = useAuth();
  return useQuery({
    queryKey: mealPlanKeys.week(user?.id ?? 'anonymous', weekStart),
    enabled: enabled && !!user && isSupabaseConfigured,
    queryFn: () => fetchPlan(user!.id, weekStart),
  });
}

/** Today's targets as planner targets (null before onboarding / without targets). */
export function usePlanTargets(): { targets: nutrition.PlanTargets | null; isLoading: boolean; isError: boolean } {
  const q = useCurrentTargets();
  const row = q.data?.current ?? null;
  const targets =
    row && row.kcal > 0
      ? { kcal: row.kcal, protein_g: Number(row.protein_g), carb_g: Number(row.carb_g), fat_g: Number(row.fat_g) }
      : null;
  return { targets, isLoading: q.isLoading, isError: q.isError };
}

function invalidatePlan(qc: QueryClient) {
  return qc.invalidateQueries({ queryKey: mealPlanKeys.all });
}

/** Same as nutrition's `invalidateMealQueries`: every day's meals, ranges and Stats' macro split. */
function invalidateDiary(qc: QueryClient) {
  return Promise.all([
    qc.invalidateQueries({ queryKey: ['nutrition'] }),
    qc.invalidateQueries({ queryKey: ['progress', 'macros'] }),
  ]);
}

type NewItem = nutrition.PlanItem & { id?: string };

/** Insert rows for items without an id; positions follow the order within each (day, slot). */
function insertRows(planId: string, items: readonly NewItem[]): TablesInsert<'meal_plan_items'>[] {
  const pos = new Map<string, number>();
  const out: TablesInsert<'meal_plan_items'>[] = [];
  for (const it of items) {
    const k = `${it.date}:${it.slot}`;
    const p = pos.get(k) ?? 0;
    pos.set(k, p + 1);
    if (it.id) continue;
    out.push({
      plan_id: planId,
      local_date: it.date,
      slot: it.slot,
      position: Math.min(50, p),
      dish_kind: it.ref.kind,
      dish_id: it.ref.id,
      servings: Math.round(it.servings * 100) / 100,
      locked: !!it.locked,
    });
  }
  return out;
}

export type SavePlanInput = {
  weekStart: string;
  settings: nutrition.MealPlanSettings;
  targets: nutrition.PlanTargets;
  /** Days to (re)build; omitted = the whole week. Locked and eaten items always stay. */
  dates?: string[];
};

export type SavePlanResult = { planId: string; changed: number; kept: number };

/**
 * Creates the week's plan or rebuilds days of it: saves the settings, generates on device, inserts
 * the new items first and only then removes the replaced ones (a failed insert loses nothing).
 */
export function useSavePlan() {
  const qc = useQueryClient();
  const { user } = useAuth();
  return useMutation({
    mutationFn: async (input: SavePlanInput): Promise<SavePlanResult> => {
      if (!user) throw new Error('not_signed_in');
      assertSupabase();
      const { data: plan, error } = await supabase
        .from('meal_plans')
        .upsert(
          { user_id: user.id, week_start: input.weekStart, settings: toJsonValue(input.settings) },
          { onConflict: 'user_id,week_start' },
        )
        .select('*')
        .single();
      if (error) throw error;
      const current = await fetchPlan(user.id, input.weekStart);
      const existing = current?.items ?? [];
      const rebuild = new Set(input.dates ?? nutrition.planWeekDates(input.weekStart));
      const generated = nutrition.generateMealPlan({
        weekStart: input.weekStart,
        targets: input.targets,
        settings: input.settings,
        existing,
        dates: [...rebuild],
        seed: nutrition.seedFromString(`${user.id}:${input.weekStart}:${Date.now()}`),
      }) as NewItem[];
      const rows = insertRows(plan.id, generated);
      if (rows.length > 0) {
        const { error: e2 } = await supabase.from('meal_plan_items').insert(rows);
        if (e2) throw e2;
      }
      const keptIds = new Set(generated.map((g) => g.id).filter((id): id is string => !!id));
      const remove = existing.filter((it) => rebuild.has(it.date) && !keptIds.has(it.id)).map((it) => it.id);
      if (remove.length > 0) {
        const { error: e3 } = await supabase.from('meal_plan_items').delete().in('id', remove);
        if (e3) throw e3;
      }
      const kept = existing.filter((it) => rebuild.has(it.date) && keptIds.has(it.id)).length;
      return { planId: plan.id, changed: rows.length, kept };
    },
    onSettled: () => invalidatePlan(qc),
  });
}

type ItemPatch = { locked?: boolean; ref?: nutrition.DishRef; servings?: number };

/** Lock / unlock or swap one item (optimistic). */
export function useUpdatePlanItem(weekStart: string) {
  const qc = useQueryClient();
  const { user } = useAuth();
  const key = mealPlanKeys.week(user?.id ?? 'anonymous', weekStart);
  return useMutation({
    mutationFn: async ({ id, patch }: { id: string; patch: ItemPatch }) => {
      assertSupabase();
      const { error } = await supabase
        .from('meal_plan_items')
        .update({
          ...(patch.locked != null ? { locked: patch.locked } : {}),
          ...(patch.ref ? { dish_kind: patch.ref.kind, dish_id: patch.ref.id } : {}),
          ...(patch.servings != null ? { servings: Math.round(patch.servings * 100) / 100 } : {}),
        })
        .eq('id', id);
      if (error) throw error;
    },
    onMutate: async ({ id, patch }) => {
      await qc.cancelQueries({ queryKey: key });
      const prev = qc.getQueryData<MealPlanData | null>(key);
      if (prev) {
        const items: MealPlanItem[] = prev.items.map((it) =>
          it.id === id
            ? { ...it, locked: patch.locked ?? !!it.locked, ref: patch.ref ?? it.ref, servings: patch.servings ?? it.servings }
            : it,
        );
        qc.setQueryData<MealPlanData | null>(key, (old) => (old ? { ...old, items } : old));
      }
      return { prev };
    },
    onError: (_e, _v, ctx) => {
      if (ctx?.prev !== undefined) qc.setQueryData(key, ctx.prev);
    },
    onSettled: () => invalidatePlan(qc),
  });
}

/** Adds one dish to a day of an existing plan (recipe detail "Thêm vào thực đơn"). */
export function useAddPlanItem() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({ planId, item, position }: { planId: string; item: nutrition.PlanItem; position: number }) => {
      assertSupabase();
      const { error } = await supabase.from('meal_plan_items').insert({
        plan_id: planId,
        local_date: item.date,
        slot: item.slot,
        position: Math.min(50, position),
        dish_kind: item.ref.kind,
        dish_id: item.ref.id,
        servings: Math.round(item.servings * 100) / 100,
        locked: true,
      });
      if (error) throw error;
    },
    onSettled: () => invalidatePlan(qc),
  });
}

/** What a dish is logged as: display name and portion text in the app language. */
export type EatLine = { item: Pick<MealPlanItem, 'id' | 'ref' | 'servings'>; name: string; portionText: string };

function mealItemInsert(line: EatLine, mealId: string, userId: string): TablesInsert<'meal_items'> {
  const n = nutrition.planItemNutrients(line.item);
  const isFood = line.item.ref.kind === 'food';
  const food = isFood ? nutrition.builtinFoodById(line.item.ref.id) : null;
  const extras = food ? nutrition.roundExtras(nutrition.scaleExtras(nutrition.builtinExtras(food), line.item.servings)) : null;
  return {
    meal_entry_id: mealId,
    user_id: userId,
    name: line.name.slice(0, 120),
    portion_text: line.portionText,
    quantity: line.item.servings > 0 ? line.item.servings : 1,
    ...n,
    ...(extras ?? {}),
    // Built-in foods carry the database mark (an estimate the item editor understands).
    clarifications: food ? toJson([builtinMark(food.id)]) : null,
  };
}

/**
 * "Đã ăn": logs the dishes as ONE diary meal of their slot on their day (today or a past day –
 * future days are refused) and links each plan item to it. Resolves the new meal id.
 */
export function useMarkEaten() {
  const qc = useQueryClient();
  const { user } = useAuth();
  return useMutation({
    meta: { sync: 'meal' },
    mutationFn: async ({ date, slot, lines }: { date: string; slot: nutrition.MealSlot; lines: EatLine[] }) => {
      if (!user) throw new Error('not_signed_in');
      if (date > localToday()) throw new Error('future_day');
      if (lines.length === 0) throw new Error('nothing_to_log');
      assertSupabase();
      const { data: entry, error } = await supabase
        .from('meal_entries')
        .insert({
          user_id: user.id,
          meal_slot: slot,
          source: 'library',
          ...mealTimeFields(date, slot, new Date(), deviceTimeZone()),
        })
        .select('id')
        .single();
      if (error) throw error;
      const { data: rows, error: e2 } = await supabase
        .from('meal_items')
        .insert(lines.map((l) => mealItemInsert(l, entry.id, user.id)))
        .select('id');
      if (e2 || !rows || rows.length !== lines.length) {
        await supabase.from('meal_entries').delete().eq('id', entry.id);
        throw e2 ?? new Error('insert_failed');
      }
      for (let i = 0; i < lines.length; i++) {
        const { error: e3 } = await supabase
          .from('meal_plan_items')
          .update({ eaten_meal_id: entry.id, eaten_item_id: rows[i]!.id })
          .eq('id', lines[i]!.item.id);
        if (e3) throw e3;
      }
      return entry.id;
    },
    onSettled: () => Promise.all([invalidatePlan(qc), invalidateDiary(qc)]),
  });
}

/**
 * Undoes "Đã ăn" for items: unlinks them, deletes their diary items, and deletes a diary meal
 * that is left empty.
 */
export function useUnmarkEaten() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (items: readonly Pick<MealPlanItem, 'id' | 'eatenMealId' | 'eatenItemId'>[]) => {
      assertSupabase();
      const ids = items.map((i) => i.id);
      const { error } = await supabase.from('meal_plan_items').update({ eaten_meal_id: null, eaten_item_id: null }).in('id', ids);
      if (error) throw error;
      const itemIds = items.map((i) => i.eatenItemId).filter((x): x is string => !!x);
      if (itemIds.length > 0) {
        const { error: e2 } = await supabase.from('meal_items').delete().in('id', itemIds);
        if (e2) throw e2;
      }
      for (const mealId of new Set(items.map((i) => i.eatenMealId).filter((x): x is string => !!x))) {
        const { count, error: e3 } = await supabase
          .from('meal_items')
          .select('id', { count: 'exact', head: true })
          .eq('meal_entry_id', mealId);
        if (e3) throw e3;
        if ((count ?? 0) === 0) await supabase.from('meal_entries').delete().eq('id', mealId);
      }
    },
    onSettled: () => Promise.all([invalidatePlan(qc), invalidateDiary(qc)]),
  });
}

/** Logs servings of a recipe now (recipe detail "Ghi đã ăn"). Resolves the meal id (for undo). */
export function useLogRecipe() {
  const qc = useQueryClient();
  const { user } = useAuth();
  return useMutation({
    meta: { sync: 'meal' },
    mutationFn: async ({ slot, line }: { slot: nutrition.MealSlot; line: Omit<EatLine, 'item'> & { item: Pick<MealPlanItem, 'ref' | 'servings'> } }) => {
      if (!user) throw new Error('not_signed_in');
      assertSupabase();
      const { data: entry, error } = await supabase
        .from('meal_entries')
        .insert({ user_id: user.id, meal_slot: slot, source: 'library', ...mealTimeFields(null, slot, new Date(), deviceTimeZone()) })
        .select('id')
        .single();
      if (error) throw error;
      const { error: e2 } = await supabase
        .from('meal_items')
        .insert(mealItemInsert({ ...line, item: { ...line.item, id: '' } }, entry.id, user.id));
      if (e2) {
        await supabase.from('meal_entries').delete().eq('id', entry.id);
        throw e2;
      }
      return entry.id;
    },
    onSettled: () => invalidateDiary(qc),
  });
}

// ---------------------------------------------------------------------------------------------
// Shopping list marks

export function useGroceryChecks(planId: string | null | undefined) {
  const { user } = useAuth();
  return useQuery({
    queryKey: mealPlanKeys.grocery(user?.id ?? 'anonymous', planId ?? 'none'),
    enabled: !!user && !!planId && isSupabaseConfigured,
    queryFn: async (): Promise<GroceryCheckRow[]> => {
      assertSupabase();
      const { data, error } = await supabase.from('meal_plan_grocery_checks').select('*').eq('plan_id', planId!);
      if (error) throw error;
      return data ?? [];
    },
  });
}

type CheckPatch = { item_key: string; checked?: boolean; at_home?: boolean; label?: string | null };

/** Bought / at home marks and own lines (upsert, optimistic). */
export function useSetGroceryCheck(planId: string | null | undefined) {
  const qc = useQueryClient();
  const { user } = useAuth();
  const key = mealPlanKeys.grocery(user?.id ?? 'anonymous', planId ?? 'none');
  return useMutation({
    mutationFn: async (patch: CheckPatch) => {
      if (!planId) throw new Error('no_plan');
      assertSupabase();
      const prev = qc.getQueryData<GroceryCheckRow[]>(key)?.find((r) => r.item_key === patch.item_key);
      const { error } = await supabase.from('meal_plan_grocery_checks').upsert(
        {
          plan_id: planId,
          item_key: patch.item_key,
          checked: patch.checked ?? prev?.checked ?? false,
          at_home: patch.at_home ?? prev?.at_home ?? false,
          label: patch.label !== undefined ? patch.label : (prev?.label ?? null),
        },
        { onConflict: 'plan_id,item_key' },
      );
      if (error) throw error;
    },
    onMutate: async (patch) => {
      await qc.cancelQueries({ queryKey: key });
      const prev = qc.getQueryData<GroceryCheckRow[]>(key);
      const rows = prev ?? [];
      const old = rows.find((r) => r.item_key === patch.item_key);
      const next: GroceryCheckRow = {
        plan_id: planId ?? '',
        item_key: patch.item_key,
        checked: patch.checked ?? old?.checked ?? false,
        at_home: patch.at_home ?? old?.at_home ?? false,
        label: patch.label !== undefined ? patch.label : (old?.label ?? null),
        updated_at: new Date().toISOString(),
      };
      qc.setQueryData<GroceryCheckRow[]>(key, old ? rows.map((r) => (r.item_key === patch.item_key ? next : r)) : [...rows, next]);
      return { prev };
    },
    onError: (_e, _v, ctx) => {
      if (ctx?.prev !== undefined) qc.setQueryData(key, ctx.prev);
    },
    onSettled: () => qc.invalidateQueries({ queryKey: key }),
  });
}

/** Removes an own line of the shopping list. */
export function useDeleteGroceryCheck(planId: string | null | undefined) {
  const qc = useQueryClient();
  const { user } = useAuth();
  const key = mealPlanKeys.grocery(user?.id ?? 'anonymous', planId ?? 'none');
  return useMutation({
    mutationFn: async (itemKey: string) => {
      if (!planId) throw new Error('no_plan');
      assertSupabase();
      const { error } = await supabase.from('meal_plan_grocery_checks').delete().eq('plan_id', planId).eq('item_key', itemKey);
      if (error) throw error;
    },
    onSettled: () => qc.invalidateQueries({ queryKey: key }),
  });
}
