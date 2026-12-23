import { nutrition, time } from '@aurafit/core';
import { StorageBuckets, type Tables, type TablesInsert, type TablesUpdate } from '@aurafit/db';
import { useMutation, useQuery, useQueryClient, type QueryClient } from '@tanstack/react-query';

import { isMissingBackend } from '@/features/account/errors';
import { localToday } from '@/features/coach/lib/clock';
import { isRecord, toJson } from '@/features/coach/lib/json';
import { useAuth } from '@/lib/auth';
import { deviceTimeZone } from '@/lib/locale';
import { assertSupabase, isSupabaseConfigured, supabase } from '@/lib/supabase';
import { z } from '@/lib/zod';

import { AnalyzeResponseSchema, type AnalyzeResponse, type ComputedItem, type MealSlot } from './analysis';
import { systemFoodImagePath, type SystemFoodImageMap } from './foodImages';
import {
  addMealPhotoPatch,
  coverMealPhotoPatch,
  mealThumbPathOf,
  newMealPhotoPaths,
  removeMealPhotoPatch,
  type MealPhotoPatch,
} from './mealPhotos';
import { mealTimeFields, pastEatenAt } from './logDate';
import {
  addPartsToMeal,
  deleteMealIfEmpty,
  deleteMealItem,
  insertSavedFood,
  moveMealItem,
  movedMealEatenAt,
  restoreMeal,
  restoreMeals,
  restoreSavedFood,
  savedFoodFromMeal,
  undoAdd,
  undoDeleteItem,
  undoMove,
  type AddPart,
  type AddResult,
  type DeleteItemResult,
  type MoveResult,
} from './mealOps';

export type MealEntry = Tables<'meal_entries'>;
export type MealItem = Tables<'meal_items'>;
export type MealWithItems = MealEntry & { meal_items: MealItem[] };
export type SavedFood = Tables<'saved_foods'> & { saved_food_items: Tables<'saved_food_items'>[] };
export type NutritionTargetRow = Tables<'nutrition_targets'>;
export type GoalRow = Tables<'goals'>;
export type BarcodeProduct = Tables<'barcode_products'>;
export type FreeDayRow = Tables<'free_days'>;

export const nutritionKeys = {
  all: ['nutrition'] as const,
  targets: (uid: string) => ['nutrition', 'targets', uid] as const,
  goal: (uid: string) => ['nutrition', 'goal', uid] as const,
  meals: (uid: string, day: string) => ['nutrition', 'meals', uid, day] as const,
  intake: (uid: string, start: string, end: string) => ['nutrition', 'intake', uid, start, end] as const,
  saved: (uid: string) => ['nutrition', 'saved', uid] as const,
  recent: (uid: string) => ['nutrition', 'recent', uid] as const,
  recentSince: (uid: string, since: string) => ['nutrition', 'recent-since', uid, since] as const,
  meal: (uid: string, id: string) => ['nutrition', 'meal', uid, id] as const,
  photo: (path: string) => ['nutrition', 'photo', path] as const,
  barcode: (code: string) => ['nutrition', 'barcode', code] as const,
  freeDays: (uid: string, start: string, end: string) => ['nutrition', 'free-days', uid, start, end] as const,
  /** Every food photo of the user, food_key → path (one query for the whole "Thêm món" grid). */
  foodPhotos: (uid: string) => ['nutrition', 'food-photos', uid] as const,
  foodMicros: (foodId: string) => ['nutrition', 'food-micros-v2', foodId] as const,
  /** System pictures of library foods (NUT-23), food id → public URL; the same for everyone. */
  systemFoodImages: () => ['nutrition', 'system-food-images'] as const,
  canEditFoodImages: (uid: string) => ['nutrition', 'can-edit-food-images', uid] as const,
};

const MEAL_SELECT = '*, meal_items(*)';

// ---------------------------------------------------------------------------------------------
// Targets & goal

/** Latest target row in effect today (`null` before onboarding / without account). */
export function useCurrentTargets() {
  const { user } = useAuth();
  return useQuery({
    queryKey: nutritionKeys.targets(user?.id ?? 'anonymous'),
    enabled: !!user && isSupabaseConfigured,
    queryFn: async (): Promise<{ current: NutritionTargetRow | null; history: NutritionTargetRow[] }> => {
      assertSupabase();
      const { data, error } = await supabase
        .from('nutrition_targets')
        .select('*')
        .eq('user_id', user!.id)
        .lte('effective_from', localToday())
        .order('effective_from', { ascending: false })
        .order('created_at', { ascending: false })
        .limit(12);
      if (error) throw error;
      const rows = data ?? [];
      return { current: rows[0] ?? null, history: rows };
    },
  });
}

/** Numbers from `nutrition_targets.explanation` the UI needs (safety floor, daily delta). */
const ExplanationSchema = z
  .object({
    bmrKcal: z.number(),
    activityFactor: z.number(),
    tdeeKcal: z.number(),
    floorKcal: z.number(),
    floorApplied: z.boolean(),
    effectiveDailyDeltaKcal: z.number(),
    effectiveKgPerWeek: z.number(),
    resolvedPace: z.string().nullable(),
    goal: z.string(),
    previousTdeeKcal: z.number(),
    newTdeeKcal: z.number(),
    avgIntakeKcal: z.number().nullable(),
    trendChangeKg: z.number().nullable(),
  })
  .partial();
export type TargetExplanation = z.output<typeof ExplanationSchema>;

export function parseExplanation(value: unknown): TargetExplanation {
  if (!isRecord(value)) return {};
  const r = ExplanationSchema.safeParse(value);
  return r.success ? r.data : {};
}

/** Current goal (latest row with effective_from ≤ today). */
export function useCurrentGoal() {
  const { user } = useAuth();
  return useQuery({
    queryKey: nutritionKeys.goal(user?.id ?? 'anonymous'),
    enabled: !!user && isSupabaseConfigured,
    queryFn: async (): Promise<GoalRow | null> => {
      assertSupabase();
      const { data, error } = await supabase
        .from('goals')
        .select('*')
        .eq('user_id', user!.id)
        .lte('effective_from', localToday())
        .order('effective_from', { ascending: false })
        .order('created_at', { ascending: false })
        .limit(1)
        .maybeSingle();
      if (error) throw error;
      return data;
    },
  });
}

// ---------------------------------------------------------------------------------------------
// Meals

export function useMealsForDay(day: string) {
  const { user } = useAuth();
  return useQuery({
    queryKey: nutritionKeys.meals(user?.id ?? 'anonymous', day),
    enabled: !!user && isSupabaseConfigured,
    queryFn: async (): Promise<MealWithItems[]> => {
      assertSupabase();
      const { data, error } = await supabase
        .from('meal_entries')
        .select(MEAL_SELECT)
        .eq('user_id', user!.id)
        .eq('local_date', day)
        .order('eaten_at', { ascending: true });
      if (error) throw error;
      return (data ?? []) as MealWithItems[];
    },
  });
}

/** kcal eaten per local date in [start, end] (weekly budget, free-day quote). */
export function useIntakeByDay(start: string, end: string) {
  const { user } = useAuth();
  return useQuery({
    queryKey: nutritionKeys.intake(user?.id ?? 'anonymous', start, end),
    enabled: !!user && isSupabaseConfigured,
    queryFn: async (): Promise<Record<string, number>> => {
      assertSupabase();
      const { data, error } = await supabase
        .from('meal_entries')
        .select('local_date, meal_items(kcal)')
        .eq('user_id', user!.id)
        .gte('local_date', start)
        .lte('local_date', end);
      if (error) throw error;
      const out: Record<string, number> = {};
      for (const row of data ?? []) {
        const kcal = (row.meal_items ?? []).reduce((s, i) => s + (i.kcal ?? 0), 0);
        out[row.local_date] = (out[row.local_date] ?? 0) + kcal;
      }
      return out;
    },
  });
}

/** "Món của tôi" ordered by use. */
export function useSavedFoods() {
  const { user } = useAuth();
  return useQuery({
    queryKey: nutritionKeys.saved(user?.id ?? 'anonymous'),
    enabled: !!user && isSupabaseConfigured,
    queryFn: async (): Promise<SavedFood[]> => {
      assertSupabase();
      const { data, error } = await supabase
        .from('saved_foods')
        .select('*, saved_food_items(*)')
        .eq('user_id', user!.id)
        .order('use_count', { ascending: false })
        .limit(60);
      if (error) throw error;
      return (data ?? []) as SavedFood[];
    },
  });
}

/** Last meals (recent / repeat, NUT-06). */
export function useRecentMeals(limit = 12) {
  const { user } = useAuth();
  return useQuery({
    queryKey: nutritionKeys.recent(user?.id ?? 'anonymous'),
    enabled: !!user && isSupabaseConfigured,
    queryFn: async (): Promise<MealWithItems[]> => {
      assertSupabase();
      const { data, error } = await supabase
        .from('meal_entries')
        .select(MEAL_SELECT)
        .eq('user_id', user!.id)
        .order('eaten_at', { ascending: false })
        .limit(limit);
      if (error) throw error;
      return (data ?? []) as MealWithItems[];
    },
  });
}

type ItemInsert = Omit<TablesInsert<'meal_items'>, 'meal_entry_id' | 'user_id'>;

/**
 * After a meal is added, removed or restored – on any day, not only today. The 'nutrition' prefix
 * holds every day's meals, the intake ranges (weekly budget, energy rows), the energy target
 * history and the food extras; Stats' macro split reads meals of a range too.
 */
function invalidateMealQueries(qc: QueryClient) {
  return Promise.all([
    qc.invalidateQueries({ queryKey: nutritionKeys.all }),
    qc.invalidateQueries({ queryKey: ['progress', 'macros'] }),
  ]);
}

async function insertMeal(input: {
  userId: string;
  slot: MealSlot;
  source: MealEntry['source'];
  items: ItemInsert[];
  photoPath?: string | null;
  aiRequestId?: string | null;
  /** Past day to log for ("Ghi bù", see logDate.ts); omitted / null = today, eaten now. */
  date?: string | null;
}): Promise<string> {
  assertSupabase();
  const { data: entry, error } = await supabase
    .from('meal_entries')
    .insert({
      user_id: input.userId,
      meal_slot: input.slot,
      source: input.source,
      ...mealTimeFields(input.date, input.slot, new Date(), deviceTimeZone()),
      photo_path: input.photoPath ?? null,
      ai_request_id: input.aiRequestId ?? null,
    })
    .select('id')
    .single();
  if (error) throw error;
  if (input.items.length > 0) {
    const { error: itemsError } = await supabase
      .from('meal_items')
      .insert(input.items.map((i) => ({ ...i, meal_entry_id: entry.id, user_id: input.userId })));
    if (itemsError) {
      await supabase.from('meal_entries').delete().eq('id', entry.id);
      throw itemsError;
    }
  }
  return entry.id;
}

const nutrientsOf = (n: nutrition.NutrientLike): nutrition.Nutrients => nutrition.roundNutrients(n);
/** Extras as stored; unknown stays NULL (never 0). */
const extrasOf = (e: nutrition.ExtraLike | undefined): nutrition.ExtraNutrients => nutrition.roundExtras(e ?? {});

/**
 * Saves a confirmed draft (photo / text / barcode) or the manual add tray (`library`: built-in
 * foods, My foods, quick add) as ONE meal with its items, optionally adds it to "Món của tôi",
 * and counts the use of the saved foods it contains (`countUse`). Resolves the new meal id.
 */
export function useSaveMeal() {
  const qc = useQueryClient();
  const { user } = useAuth();
  return useMutation({
    // Offline (web) the mutation waits in the sync queue; the banner labels it as a meal.
    meta: { sync: 'meal' },
    mutationFn: async (input: {
      slot: MealSlot;
      source: 'photo' | 'text' | 'barcode' | 'library';
      items: ComputedItem[];
      photoPath?: string | null;
      aiRequestId?: string | null;
      saveAs?: string | null;
      countUse?: readonly { id: string; use_count: number }[];
      /** Past day to log for ("Ghi bù"); omitted / null = today. */
      date?: string | null;
    }): Promise<string> => {
      if (!user) throw new Error('not_signed_in');
      const mealId = await insertMeal({
        userId: user.id,
        slot: input.slot,
        source: input.source,
        date: input.date,
        photoPath: input.photoPath,
        aiRequestId: input.aiRequestId,
        items: input.items.map((i) => ({
          name: i.name,
          portion_text: i.portionText,
          quantity: i.quantity > 0 ? i.quantity : 1,
          ...nutrientsOf(i.final),
          ...extrasOf(i.finalExtras),
          confidence: i.confidence,
          clarifications: i.clarifications.length > 0 ? toJson(i.clarifications) : null,
          barcode: i.barcode ?? null,
          saved_food_id: i.savedFoodId ?? null,
        })),
      });
      const name = input.saveAs?.trim();
      if (name) {
        const totals = {
          ...nutrition.sumNutrients(input.items.map((i) => i.final)),
          ...extrasOf(nutrition.sumExtrasStrict(input.items.map((i) => i.finalExtras ?? nutrition.unknownExtras()))),
        };
        const { data: food, error } = await supabase
          .from('saved_foods')
          .insert({
            user_id: user.id,
            name: name.slice(0, 120),
            kind: input.items.length > 1 ? 'combo' : 'item',
            usual_slot: input.slot,
            use_count: 1,
            last_used_at: new Date().toISOString(),
            ...totals,
          })
          .select('id')
          .single();
        if (error) throw error;
        if (input.items.length > 1) {
          const { error: e2 } = await supabase.from('saved_food_items').insert(
            input.items.map((i) => ({
              saved_food_id: food.id,
              name: i.name,
              quantity: 1,
              ...nutrientsOf(i.final),
              ...extrasOf(i.finalExtras),
            })),
          );
          if (e2) throw e2;
        }
      }
      // Best effort: the meal is logged even if a counter update fails.
      const now = new Date().toISOString();
      for (const used of input.countUse ?? []) {
        await supabase.from('saved_foods').update({ use_count: used.use_count + 1, last_used_at: now }).eq('id', used.id);
      }
      return mealId;
    },
    onSuccess: () => invalidateMealQueries(qc),
  });
}

/**
 * "Tạo món mới": inserts a custom food into "Món của tôi" (kind `item`, nutrients of one serving;
 * the serving is encoded in the name, see `nutrition.encodeSavedFoodName`). Resolves the new row.
 */
export function useCreateSavedFood() {
  const qc = useQueryClient();
  const { user } = useAuth();
  return useMutation({
    mutationFn: async (input: { name: string; nutrients: nutrition.Nutrients; slot: MealSlot }): Promise<SavedFood> => {
      assertSupabase();
      if (!user) throw new Error('not_signed_in');
      const { data, error } = await supabase
        .from('saved_foods')
        .insert({
          user_id: user.id,
          name: input.name.trim().slice(0, 120),
          kind: 'item',
          usual_slot: input.slot,
          use_count: 0,
          ...nutrientsOf(input.nutrients),
        })
        .select('*')
        .single();
      if (error) throw error;
      return { ...data, saved_food_items: [] };
    },
    onSettled: () => qc.invalidateQueries({ queryKey: nutritionKeys.all }),
  });
}

/** Logs a saved food (or combo) with a portion multiplier (NUT-05); `date` = past day, default today. */
export function useLogSavedFood() {
  const qc = useQueryClient();
  const { user } = useAuth();
  return useMutation({
    mutationFn: async ({
      food,
      portion,
      slot,
      date,
    }: {
      food: SavedFood;
      portion: number;
      slot: MealSlot;
      date?: string | null;
    }) => {
      if (!user) throw new Error('not_signed_in');
      const parts =
        food.kind === 'combo' && food.saved_food_items.length > 0
          ? food.saved_food_items.map((p) => ({
              name: p.name,
              n: nutrition.scaleNutrients(p, portion),
              x: nutrition.scaleExtras(p, portion),
            }))
          : [{ name: food.name, n: nutrition.scaleNutrients(food, portion), x: nutrition.scaleExtras(food, portion) }];
      await insertMeal({
        userId: user.id,
        slot,
        source: 'library',
        date,
        items: parts.map((p) => ({ name: p.name, quantity: portion, ...p.n, ...extrasOf(p.x), saved_food_id: food.id })),
      });
      await supabase
        .from('saved_foods')
        .update({ use_count: food.use_count + 1, last_used_at: new Date().toISOString() })
        .eq('id', food.id);
    },
    onSuccess: () => invalidateMealQueries(qc),
  });
}

/** Copies an earlier meal into today, or into the past day `date` (NUT-06 "Lặp lại bữa"). */
export function useRepeatMeal() {
  const qc = useQueryClient();
  const { user } = useAuth();
  return useMutation({
    mutationFn: async ({
      meal,
      slot,
      date,
    }: {
      meal: MealWithItems;
      slot: MealSlot;
      date?: string | null;
    }): Promise<string> => {
      if (!user) throw new Error('not_signed_in');
      return insertMeal({
        userId: user.id,
        slot,
        source: 'recent',
        date,
        items: meal.meal_items.map((i) => ({
          name: i.name,
          portion_text: i.portion_text,
          quantity: i.quantity,
          ...nutrientsOf(i),
          ...extrasOf(i),
          saved_food_id: i.saved_food_id,
          barcode: i.barcode,
        })),
      });
    },
    onSuccess: () => invalidateMealQueries(qc),
  });
}

/** Logs a single ad-hoc suggestion part list (from "Ăn gì bây giờ?"); `date` = past day, default today. */
export function useLogSuggestion() {
  const qc = useQueryClient();
  const { user } = useAuth();
  return useMutation({
    mutationFn: async ({
      parts,
      slot,
      date,
    }: {
      parts: { food: SavedFood; portion: number; nutrients: nutrition.Nutrients }[];
      slot: MealSlot;
      date?: string | null;
    }) => {
      if (!user) throw new Error('not_signed_in');
      await insertMeal({
        userId: user.id,
        slot,
        source: 'library',
        date,
        items: parts.map((p) => ({ name: p.food.name, quantity: p.portion, ...p.nutrients, saved_food_id: p.food.id })),
      });
    },
    onSuccess: () => invalidateMealQueries(qc),
  });
}

/** Deletes a meal (items cascade). The caller keeps the `MealWithItems` to offer undo (`useRestoreMeal`). */
export function useDeleteMeal() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (mealId: string) => {
      assertSupabase();
      const { error } = await supabase.from('meal_entries').delete().eq('id', mealId);
      if (error) throw error;
    },
    onSuccess: () => invalidateMealQueries(qc),
  });
}

/** Undo of a deleted meal: re-inserts the entry and its items with the same ids. */
export function useRestoreMeal() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (meal: MealWithItems) => {
      assertSupabase();
      await restoreMeal(supabase, meal);
    },
    onSettled: () => invalidateMealQueries(qc),
  });
}

/** Deletes every entry of a slot at once (items cascade). Undo with `useRestoreMeals`. */
export function useDeleteMeals() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (meals: readonly MealWithItems[]) => {
      assertSupabase();
      const { error } = await supabase.from('meal_entries').delete().in('id', meals.map((m) => m.id));
      if (error) throw error;
    },
    onSettled: () => invalidateMealQueries(qc),
  });
}

export function useRestoreMeals() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (meals: readonly MealWithItems[]) => {
      assertSupabase();
      await restoreMeals(supabase, meals);
    },
    onSettled: () => invalidateMealQueries(qc),
  });
}

/** One meal with its items (edit item, old meal links). `null` once deleted / not visible. */
export function useMeal(id: string | undefined) {
  const { user } = useAuth();
  const qc = useQueryClient();
  return useQuery({
    queryKey: nutritionKeys.meal(user?.id ?? 'anonymous', id ?? ''),
    enabled: !!user && isSupabaseConfigured && !!id,
    // Opened from the Diary: show the row already in the day list while the detail loads.
    placeholderData: () => {
      for (const [, meals] of qc.getQueriesData<MealWithItems[]>({ queryKey: ['nutrition', 'meals'] })) {
        const hit = meals?.find((m) => m.id === id);
        if (hit) return hit;
      }
      return undefined;
    },
    queryFn: async (): Promise<MealWithItems | null> => {
      assertSupabase();
      const { data, error } = await supabase
        .from('meal_entries')
        .select(MEAL_SELECT)
        .eq('id', id!)
        .eq('user_id', user!.id)
        .maybeSingle();
      if (error) throw error;
      return (data as MealWithItems | null) ?? null;
    },
  });
}

/** Signed URL (1 h) of a photo in the private `meal-photos` bucket. */
export function useMealPhotoUrl(path: string | null | undefined) {
  const { user } = useAuth();
  return useQuery({
    queryKey: nutritionKeys.photo(path ?? ''),
    enabled: !!path && !!user && isSupabaseConfigured,
    staleTime: 50 * 60_000,
    queryFn: async (): Promise<string> => {
      assertSupabase();
      const { data, error } = await supabase.storage.from(StorageBuckets.mealPhotos).createSignedUrl(path!, 3600);
      if (error) throw error;
      return data.signedUrl;
    },
  });
}

type MealPatch = Pick<TablesUpdate<'meal_entries'>, 'meal_slot' | 'eaten_at' | 'is_shared'>;

/**
 * The day list every meal screen reads: change it at once, before the server answers. Returns the
 * list to put back when the save fails.
 */
function usePatchDay() {
  const qc = useQueryClient();
  const { user } = useAuth();
  const keyOf = (day: string) => nutritionKeys.meals(user?.id ?? 'anonymous', day);
  const patch = async (day: string, change: (meals: MealWithItems[]) => MealWithItems[]) => {
    const key = keyOf(day);
    await qc.cancelQueries({ queryKey: key });
    const previous = qc.getQueryData<MealWithItems[]>(key);
    if (previous) qc.setQueryData<MealWithItems[]>(key, change(previous));
    return { key, previous };
  };
  const rollback = (ctx: Awaited<ReturnType<typeof patch>> | undefined) => {
    if (ctx?.previous) qc.setQueryData(ctx.key, ctx.previous);
  };
  /** The entry as the screen shows it now (a previous change may still be saving). */
  const latest = (meal: MealWithItems) =>
    qc.getQueryData<MealWithItems[]>(keyOf(meal.local_date))?.find((m) => m.id === meal.id) ?? meal;
  return { patch, rollback, latest };
}

/**
 * Slot / time / share of one or more entries of a day – saved at once, shown optimistically
 * ("Thay đổi được lưu ngay"). `onShown` runs with the optimistic change (the slot page follows its
 * dishes to the new slot in the same frame).
 */
export function useUpdateMeals() {
  const qc = useQueryClient();
  const day = usePatchDay();
  return useMutation({
    mutationFn: async ({ ids, patch }: { ids: readonly string[]; date: string; patch: MealPatch; onShown?: () => void }) => {
      assertSupabase();
      const { error } = await supabase.from('meal_entries').update(patch).in('id', [...ids]);
      if (error) throw error;
    },
    onMutate: async ({ ids, date, patch, onShown }) => {
      const ctx = await day.patch(date, (meals) => meals.map((m) => (ids.includes(m.id) ? ({ ...m, ...patch } as MealWithItems) : m)));
      onShown?.();
      return ctx;
    },
    onError: (_e, _v, ctx) => day.rollback(ctx),
    onSettled: () => invalidateMealQueries(qc),
  });
}

// ---------------------------------------------------------------------------------------------
// Meal photos (NUT-24): up to 3 per meal, cover in photo_path, the others in extra_photo_paths.

/** Saves a photo patch and shows it at once; the latest cached meal decides the order. */
function useMealPhotoPatch() {
  const qc = useQueryClient();
  const { user } = useAuth();
  const day = usePatchDay();
  const save = async (meal: MealWithItems, patch: MealPhotoPatch) => {
    assertSupabase();
    // A server without the NUT-24 column still takes the cover alone.
    const legacy = day.latest(meal).extra_photo_paths === undefined && patch.extra_photo_paths.length === 0;
    const body = legacy ? { photo_path: patch.photo_path } : patch;
    const ctx = await day.patch(meal.local_date, (meals) => meals.map((m) => (m.id === meal.id ? { ...m, ...patch } : m)));
    const { error } = await supabase.from('meal_entries').update(body).eq('id', meal.id);
    if (error) {
      day.rollback(ctx);
      throw error;
    }
  };
  const settle = () => invalidateMealQueries(qc);
  return { user, latest: day.latest, save, settle };
}

/**
 * Adds a photo to a meal: uploads the compressed photo and its thumbnail, then saves the paths.
 * `photoUri` / `thumbUri` come from compressMealPhoto (1024 px) and (MEAL_THUMB_EDGE).
 */
export function useAddMealPhoto() {
  const { user, latest, save, settle } = useMealPhotoPatch();
  return useMutation({
    mutationFn: async ({ meal, photoUri, thumbUri }: { meal: MealWithItems; photoUri: string; thumbUri: string | null }) => {
      assertSupabase();
      if (!user) throw new Error('not_signed_in');
      const { path, thumb } = newMealPhotoPaths(user.id);
      const patch = addMealPhotoPatch(latest(meal), path);
      if (!patch) throw new Error('meal_photos_full');
      const bucket = supabase.storage.from(StorageBuckets.mealPhotos);
      const up = await bucket.upload(path, await (await fetch(photoUri)).arrayBuffer(), { contentType: 'image/jpeg', upsert: false });
      if (up.error) throw up.error;
      // The thumbnail only saves data on the strip: a failed one falls back to the photo.
      if (thumbUri) {
        await bucket.upload(thumb, await (await fetch(thumbUri)).arrayBuffer(), { contentType: 'image/jpeg', upsert: false });
      }
      try {
        await save(meal, patch);
      } catch (e) {
        await bucket.remove([path, thumb]);
        throw e;
      }
      return path;
    },
    onSettled: settle,
  });
}

/** Removes a photo (and its files); removing the cover promotes the next photo. */
export function useRemoveMealPhoto() {
  const { latest, save, settle } = useMealPhotoPatch();
  return useMutation({
    mutationFn: async ({ meal, path }: { meal: MealWithItems; path: string }) => {
      const patch = removeMealPhotoPatch(latest(meal), path);
      if (!patch) return;
      await save(meal, patch);
      await supabase.storage.from(StorageBuckets.mealPhotos).remove([path, mealThumbPathOf(path)]);
      // The last photo of an entry whose dishes were all deleted: nothing left to show.
      if (meal.meal_items.length === 0) await deleteMealIfEmpty(supabase, { ...meal, ...patch });
    },
    onSettled: settle,
  });
}

/** Makes a photo the meal's cover (the Diary row and friends show it). */
export function useSetMealCover() {
  const { latest, save, settle } = useMealPhotoPatch();
  return useMutation({
    mutationFn: async ({ meal, path }: { meal: MealWithItems; path: string }) => {
      const patch = coverMealPhotoPatch(latest(meal), path);
      if (patch) await save(meal, patch);
    },
    onSettled: settle,
  });
}

type ItemUpdate = Pick<
  TablesUpdate<'meal_items'>,
  | 'name'
  | 'portion_text'
  | 'quantity'
  | 'kcal'
  | 'protein_g'
  | 'carb_g'
  | 'fat_g'
  | 'sugar_g'
  | 'fiber_g'
  | 'sodium_mg'
  | 'sat_fat_g'
  | 'cholesterol_mg'
  | 'caffeine_mg'
  | 'alcohol_g'
  | 'clarifications'
  | 'saved_food_id'
>;

/** Saves an edited item of a logged meal (screen 62, detail flow). */
export function useUpdateMealItem() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({ id, patch }: { id: string; patch: ItemUpdate }) => {
      assertSupabase();
      const { error } = await supabase.from('meal_items').update(patch).eq('id', id);
      if (error) throw error;
    },
    onSettled: () => qc.invalidateQueries({ queryKey: nutritionKeys.all }),
  });
}

/**
 * Removes one dish, and its entry when nothing is left in it (NUT-25). Gone from the screen at once,
 * back when the save fails. Keep the result to undo with `useUndoDeleteItem`.
 */
export function useDeleteMealItem() {
  const qc = useQueryClient();
  const day = usePatchDay();
  return useMutation({
    mutationFn: async ({ meal, itemId }: { meal: MealWithItems; itemId: string }): Promise<DeleteItemResult> => {
      assertSupabase();
      return deleteMealItem(supabase, meal, itemId);
    },
    onMutate: ({ meal, itemId }) =>
      day.patch(meal.local_date, (meals) =>
        meals.map((m) => (m.id === meal.id ? { ...m, meal_items: m.meal_items.filter((i) => i.id !== itemId) } : m)),
      ),
    onError: (_e, _v, ctx) => day.rollback(ctx),
    // Not awaited: the undo toast should not wait for the lists to reload.
    onSettled: () => void invalidateMealQueries(qc),
  });
}

export function useUndoDeleteItem() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (res: DeleteItemResult) => {
      assertSupabase();
      await undoDeleteItem(supabase, res);
    },
    onSettled: () => invalidateMealQueries(qc),
  });
}

/** "Lưu thành Món của tôi": the meal becomes a combo (or a single saved item). Returns its id. */
export function useSaveMealAsFood() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({ meal, name }: { meal: MealWithItems; name: string }): Promise<string> => {
      assertSupabase();
      return insertSavedFood(supabase, savedFoodFromMeal(meal, name));
    },
    onSettled: () => qc.invalidateQueries({ queryKey: nutritionKeys.all }),
  });
}

/**
 * Adds a saved food / recent item to `mealId`, or to a new meal (`slot`; today, or the past day
 * `date` at the slot's usual time) when there is none yet; counts the saved food's use (NUT-05).
 * Undo with `useUndoAdd`.
 */
export function useAddToMeal() {
  const qc = useQueryClient();
  const { user } = useAuth();
  return useMutation({
    mutationFn: async ({
      date,
      ...input
    }: {
      mealId: string | null;
      slot: MealSlot;
      source: 'library' | 'recent';
      parts: AddPart[];
      food?: SavedFood | null;
      /** Past day for a new meal ("Ghi bù"); omitted / null = today. */
      date?: string | null;
    }): Promise<AddResult> => {
      assertSupabase();
      if (!user) throw new Error('not_signed_in');
      const now = new Date();
      const at = mealTimeFields(date, input.slot, now, deviceTimeZone());
      return addPartsToMeal(supabase, {
        ...input,
        userId: user.id,
        localDate: at.local_date,
        now,
        eatenAt: at.eaten_at,
      });
    },
    onSettled: () => invalidateMealQueries(qc),
  });
}

/**
 * Moves a logged item to another slot of the same day (drag on Today's "Bữa ăn" card, NUT-22):
 * into that slot's first meal, or a new one at the slot's usual time (never in the future).
 * Undo with `useUndoMove`.
 */
export function useMoveMealItem() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (input: { itemId: string; from: MealWithItems; toSlot: MealSlot; toMealId: string | null }): Promise<MoveResult> => {
      assertSupabase();
      const usual = pastEatenAt(input.from.local_date, input.toSlot, deviceTimeZone());
      return moveMealItem(supabase, { ...input, eatenAt: movedMealEatenAt(usual, new Date()) });
    },
    onSettled: () => invalidateMealQueries(qc),
  });
}

export function useUndoMove() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (res: MoveResult) => {
      assertSupabase();
      await undoMove(supabase, res);
    },
    onSettled: () => invalidateMealQueries(qc),
  });
}

export function useUndoAdd() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (res: AddResult) => {
      assertSupabase();
      await undoAdd(supabase, res);
    },
    onSettled: () => invalidateMealQueries(qc),
  });
}

/** Rename / rescale a saved food; a combo's items are rescaled with it. */
export function useUpdateSavedFood() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({
      food,
      name,
      nutrients,
      factor,
    }: {
      food: SavedFood;
      name: string;
      /** New totals (items: the edited numbers; combos: ignored, derived from the parts). */
      nutrients: nutrition.Nutrients;
      /** Portion change applied to a combo's parts. */
      factor: number;
    }) => {
      assertSupabase();
      const combo = food.kind === 'combo' && food.saved_food_items.length > 0;
      const parts = combo
        ? food.saved_food_items.map((p) => ({ id: p.id, n: nutrition.scaleNutrients(p, factor) }))
        : [];
      const totals = combo ? nutrition.sumNutrients(parts.map((p) => p.n)) : nutrientsOf(nutrients);
      const { error } = await supabase
        .from('saved_foods')
        .update({ name: name.trim().slice(0, 120) || food.name, ...totals })
        .eq('id', food.id);
      if (error) throw error;
      for (const p of parts) {
        const { error: e2 } = await supabase.from('saved_food_items').update(p.n).eq('id', p.id);
        if (e2) throw e2;
      }
    },
    onSettled: () => qc.invalidateQueries({ queryKey: nutritionKeys.all }),
  });
}

/** Deletes a saved food (its parts cascade); keep the row to undo with `useRestoreSavedFood`. */
export function useDeleteSavedFood() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (foodId: string) => {
      assertSupabase();
      const { error } = await supabase.from('saved_foods').delete().eq('id', foodId);
      if (error) throw error;
    },
    onSettled: () => qc.invalidateQueries({ queryKey: nutritionKeys.all }),
  });
}

export function useRestoreSavedFood() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (food: SavedFood) => {
      assertSupabase();
      await restoreSavedFood(supabase, food);
    },
    onSettled: () => qc.invalidateQueries({ queryKey: nutritionKeys.all }),
  });
}

/** Meals since `days` ago, newest first (Recent tab and dish search, NUT-06). */
export function useRecentMealsSince(days = 14) {
  const { user } = useAuth();
  const since = time.addDays(localToday(), -days);
  return useQuery({
    queryKey: nutritionKeys.recentSince(user?.id ?? 'anonymous', since),
    enabled: !!user && isSupabaseConfigured,
    queryFn: async (): Promise<MealWithItems[]> => {
      assertSupabase();
      const { data, error } = await supabase
        .from('meal_entries')
        .select(MEAL_SELECT)
        .eq('user_id', user!.id)
        .gte('local_date', since)
        .order('eaten_at', { ascending: false })
        .limit(80);
      if (error) throw error;
      return (data ?? []) as MealWithItems[];
    },
  });
}

// ---------------------------------------------------------------------------------------------
// Barcode (shared cache – server writes)

export function useBarcodeProduct(code: string | null) {
  const { user } = useAuth();
  return useQuery({
    queryKey: nutritionKeys.barcode(code ?? ''),
    enabled: !!code && !!user && isSupabaseConfigured,
    staleTime: Infinity,
    queryFn: async (): Promise<BarcodeProduct | null> => {
      assertSupabase();
      const { data, error } = await supabase.from('barcode_products').select('*').eq('barcode', code!).maybeSingle();
      if (error) throw error;
      return data;
    },
  });
}

// ---------------------------------------------------------------------------------------------
// AI analysis (Edge Functions)

/** Thrown when the daily AI quota is used up (HTTP 429 `quota_exceeded`). */
export class QuotaExceededError extends Error {
  constructor() {
    super('quota_exceeded');
    this.name = 'QuotaExceededError';
  }
}

async function invokeAnalysis(
  fn: 'analyze-meal' | 'analyze-text',
  body: Record<string, unknown>,
): Promise<AnalyzeResponse> {
  assertSupabase();
  const { data, error } = await supabase.functions.invoke(fn, { body });
  if (error) {
    const status = (error as { context?: { status?: number } }).context?.status;
    if (status === 429) throw new QuotaExceededError();
    throw error;
  }
  const parsed = AnalyzeResponseSchema.safeParse(data);
  if (!parsed.success) throw new Error('invalid_ai_response');
  return parsed.data;
}

export function useAnalyzeText() {
  return useMutation({
    mutationFn: ({ text, slot }: { text: string; slot: MealSlot }) =>
      invokeAnalysis('analyze-text', { text: text.trim().slice(0, 1000), meal_slot: slot }),
  });
}

export function useAnalyzePhoto() {
  return useMutation({
    mutationFn: ({ photoPath, slot, reanalyze }: { photoPath: string; slot: MealSlot; reanalyze?: boolean }) =>
      invokeAnalysis('analyze-meal', { photo_path: photoPath, meal_slot: slot, reanalyze: !!reanalyze }),
  });
}

/** Uploads a compressed JPEG to the private bucket under `<uid>/…` and returns the path. */
export async function uploadMealPhoto(userId: string, localUri: string): Promise<string> {
  assertSupabase();
  const path = `${userId}/${Date.now()}-${Math.random().toString(36).slice(2, 8)}.jpg`;
  const body = await (await fetch(localUri)).arrayBuffer();
  const { error } = await supabase.storage
    .from(StorageBuckets.mealPhotos)
    .upload(path, body, { contentType: 'image/jpeg', upsert: false });
  if (error) throw error;
  return path;
}

// ---------------------------------------------------------------------------------------------
// Food photos (NUT-19 · NUT-23): the user's own picture of a food they made (Món của tôi, key
// "mine:<id>"; library foods show the admin's system picture). Private to them (bucket
// meal-photos, folder <uid>/foods/). Never changes the numbers.

/** Micronutrients of a food per serving, and the VDD ingredient they come from for single-food items. */
export type FoodMicros = {
  rows: nutrition.MicroRow[];
  /** Set when some values are the ingredient's per 100 g × grams (boiled egg ← "Trứng gà ta"). */
  base: { id: string; name: string; grams: number } | null;
};

/**
 * Micronutrients of a library food (NUT-21, `public.food_micros_v2`), per serving as the catalog
 * stores it: the food's own Viện Dinh dưỡng values, then what it lacks from the one VDD ingredient
 * it is made of (built-in single foods and single-food VDD dishes). Public data, so it loads
 * without an account too. Not bundled, since ~80 values a food would make the catalog several
 * times larger. Library data changes only with a migration, so it is kept for a day.
 */
export function useFoodMicros(builtinId: string | null | undefined) {
  const id = builtinId ?? null;
  return useQuery({
    queryKey: nutritionKeys.foodMicros(id ?? ''),
    enabled: !!id && isSupabaseConfigured,
    staleTime: 24 * 60 * 60 * 1000,
    gcTime: 24 * 60 * 60 * 1000,
    queryFn: async (): Promise<FoodMicros> => {
      assertSupabase();
      const { data, error } = await supabase.rpc('food_micros_v2', { p_food_id: id! });
      if (error) throw error;
      const rows = data ?? [];
      const from = rows.find((r) => r.base_id && r.base_name && r.base_grams);
      return {
        rows: rows.map((r) => ({ key: r.key, amount: Number(r.amount) })),
        base: from ? { id: from.base_id!, name: from.base_name!, grams: Number(from.base_grams) } : null,
      };
    },
  });
}

export type FoodPhotoMap = Readonly<Record<string, string>>;

/**
 * All of the user's food photos (food_key → storage path), loaded once: the "Thêm món" cards and
 * the food detail read the same map, so a photo set inside shows on the card outside at once.
 */
export function useFoodPhotos() {
  const { user } = useAuth();
  return useQuery({
    queryKey: nutritionKeys.foodPhotos(user?.id ?? 'anonymous'),
    enabled: !!user && isSupabaseConfigured,
    staleTime: 5 * 60 * 1000,
    queryFn: async (): Promise<FoodPhotoMap> => {
      assertSupabase();
      const { data, error } = await supabase.from('food_photos').select('food_key, photo_path');
      if (error) throw error;
      return Object.fromEntries((data ?? []).map((r) => [r.food_key, r.photo_path]));
    },
  });
}

/** Photo path for a food (`foodPhotoKey`), or null – from `useFoodPhotos`. */
export function useFoodPhoto(foodKey: string | null) {
  const photos = useFoodPhotos();
  return { ...photos, data: foodKey ? (photos.data?.[foodKey] ?? null) : null };
}

/** Sets (path) or clears (null) one entry of the cached photo map. */
function setCachedFoodPhoto(qc: QueryClient, uid: string, foodKey: string, path: string | null) {
  qc.setQueryData<FoodPhotoMap>(nutritionKeys.foodPhotos(uid), (prev) => {
    const next: Record<string, string> = { ...(prev ?? {}) };
    if (path) next[foodKey] = path;
    else delete next[foodKey];
    return next;
  });
}

/** Uploads a compressed JPEG as the food's photo and removes the file it replaces. */
export function useSetFoodPhoto() {
  const qc = useQueryClient();
  const { user } = useAuth();
  return useMutation({
    mutationFn: async ({ foodKey, localUri, previous }: { foodKey: string; localUri: string; previous: string | null }) => {
      assertSupabase();
      if (!user) throw new Error('not_signed_in');
      const path = `${user.id}/foods/${Date.now()}-${Math.random().toString(36).slice(2, 8)}.jpg`;
      const body = await (await fetch(localUri)).arrayBuffer();
      const up = await supabase.storage.from(StorageBuckets.mealPhotos).upload(path, body, { contentType: 'image/jpeg', upsert: false });
      if (up.error) throw up.error;
      const { error } = await supabase
        .from('food_photos')
        .upsert({ user_id: user.id, food_key: foodKey, photo_path: path, updated_at: new Date().toISOString() });
      if (error) {
        await supabase.storage.from(StorageBuckets.mealPhotos).remove([path]);
        throw error;
      }
      if (previous) await supabase.storage.from(StorageBuckets.mealPhotos).remove([previous]);
      return path;
    },
    onSuccess: (path, { foodKey }) => setCachedFoodPhoto(qc, user?.id ?? 'anonymous', foodKey, path),
  });
}

/** Removes the food's photo (row and file); the emoji picture comes back. */
export function useRemoveFoodPhoto() {
  const qc = useQueryClient();
  const { user } = useAuth();
  return useMutation({
    mutationFn: async ({ foodKey, path }: { foodKey: string; path: string }) => {
      assertSupabase();
      const { error } = await supabase.from('food_photos').delete().eq('food_key', foodKey);
      if (error) throw error;
      await supabase.storage.from(StorageBuckets.mealPhotos).remove([path]);
    },
    onSuccess: (_v, { foodKey }) => setCachedFoodPhoto(qc, user?.id ?? 'anonymous', foodKey, null),
  });
}

// ---------------------------------------------------------------------------------------------
// System pictures of library foods (NUT-23): one per food for everyone, set only by admins
// (`food_images`, public bucket food-images). See foodImages.ts for which picture a food shows.

/** Public URL of a picture in the food-images bucket. */
export function systemFoodImageUrl(path: string): string {
  return supabase.storage.from(StorageBuckets.foodImages).getPublicUrl(path).data.publicUrl;
}

/**
 * Every system picture, food id → public URL. Public data (signed-out visitors see it too), read
 * once for the whole app: cards, the food detail and meal rows share it. A server without the
 * migration has none.
 */
export function useSystemFoodImages() {
  return useQuery({
    queryKey: nutritionKeys.systemFoodImages(),
    enabled: isSupabaseConfigured,
    staleTime: 30 * 60 * 1000,
    gcTime: 24 * 60 * 60 * 1000,
    queryFn: async (): Promise<SystemFoodImageMap> => {
      assertSupabase();
      const { data, error } = await supabase.from('food_images').select('food_id, path');
      if (error) {
        if (isMissingBackend(error)) return {};
        throw error;
      }
      return Object.fromEntries((data ?? []).map((r) => [r.food_id, systemFoodImageUrl(r.path)]));
    },
  });
}

/** Whether the signed-in account may change library pictures (admin roles owner / admin / content_editor). */
export function useCanEditFoodImages() {
  const { user } = useAuth();
  return useQuery({
    queryKey: nutritionKeys.canEditFoodImages(user?.id ?? 'anonymous'),
    enabled: !!user && isSupabaseConfigured,
    staleTime: 5 * 60 * 1000,
    queryFn: async (): Promise<boolean> => {
      assertSupabase();
      const { data, error } = await supabase.rpc('can_edit_food_images');
      if (error) {
        if (isMissingBackend(error)) return false;
        throw error;
      }
      return data === true;
    },
  });
}

/** Sets (url) or clears (null) one entry of the cached system picture map. */
function setCachedSystemImage(qc: QueryClient, foodId: string, url: string | null) {
  qc.setQueryData<SystemFoodImageMap>(nutritionKeys.systemFoodImages(), (prev) => {
    const next: Record<string, string> = { ...(prev ?? {}) };
    if (url) next[foodId] = url;
    else delete next[foodId];
    return next;
  });
}

/**
 * Admin: uploads a compressed JPEG as a library food's picture for everyone, then deletes the file
 * it replaces. The server checks the role and that the food exists.
 */
export function useSetSystemFoodImage() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({ foodId, localUri }: { foodId: string; localUri: string }) => {
      assertSupabase();
      const path = systemFoodImagePath(foodId);
      const body = await (await fetch(localUri)).arrayBuffer();
      const bucket = supabase.storage.from(StorageBuckets.foodImages);
      const up = await bucket.upload(path, body, { contentType: 'image/jpeg', upsert: false, cacheControl: '31536000' });
      if (up.error) throw up.error;
      const { data: previous, error } = await supabase.rpc('admin_set_food_image', { p_food_id: foodId, p_path: path });
      if (error) {
        await bucket.remove([path]);
        throw error;
      }
      if (previous) await bucket.remove([previous]);
      return systemFoodImageUrl(path);
    },
    onSuccess: (url, { foodId }) => setCachedSystemImage(qc, foodId, url),
  });
}

/** Admin: back to the emoji picture for everyone (row and file). */
export function useRemoveSystemFoodImage() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({ foodId }: { foodId: string }) => {
      assertSupabase();
      const { data: previous, error } = await supabase.rpc('admin_remove_food_image', { p_food_id: foodId });
      if (error) throw error;
      if (previous) await supabase.storage.from(StorageBuckets.foodImages).remove([previous]);
    },
    onSuccess: (_v, { foodId }) => setCachedSystemImage(qc, foodId, null),
  });
}

// ---------------------------------------------------------------------------------------------
// Free days (NUT-09)

export function useFreeDays(start: string, end: string) {
  const { user } = useAuth();
  return useQuery({
    queryKey: nutritionKeys.freeDays(user?.id ?? 'anonymous', start, end),
    enabled: !!user && isSupabaseConfigured,
    queryFn: async (): Promise<FreeDayRow[]> => {
      assertSupabase();
      const { data, error } = await supabase
        .from('free_days')
        .select('*')
        .eq('user_id', user!.id)
        .gte('local_date', start)
        .lte('local_date', end);
      if (error) throw error;
      return data ?? [];
    },
  });
}

/** Requests (or cancels) a quota free day for a date that is not closed yet. */
export function useToggleFreeDay() {
  const qc = useQueryClient();
  const { user } = useAuth();
  return useMutation({
    mutationFn: async (input: { date: string; enable: boolean; quotedExtraKcal: number | null }) => {
      assertSupabase();
      if (!user) throw new Error('not_signed_in');
      if (input.enable) {
        const { error } = await supabase.from('free_days').insert({
          user_id: user.id,
          local_date: input.date,
          kind: 'quota',
          quoted_extra_kcal: input.quotedExtraKcal,
        });
        if (error) throw error;
      } else {
        const { error } = await supabase.from('free_days').delete().eq('user_id', user.id).eq('local_date', input.date);
        if (error) throw error;
      }
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: nutritionKeys.all }),
  });
}

/** Monday–Sunday of the week containing `day`. */
export function weekOf(day: string): { start: string; end: string; dates: string[] } {
  const { start, end } = time.weekRange(day);
  return { start, end, dates: time.weekDates(day) };
}
