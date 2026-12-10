import { useMemo } from 'react';

import { useRecentMealsSince, useSavedFoods, type SavedFood } from './api';
import type { FoodCandidate, ItemRowLike } from './itemEdit';
import { recentItems } from './mealOps';

/** A saved food in item-row shape (one "phần", no portion text – `saved_foods` has none). */
export function savedFoodRow(food: SavedFood): ItemRowLike {
  return {
    name: food.name,
    portion_text: null,
    quantity: 1,
    clarifications: null,
    confidence: null,
    saved_food_id: food.id,
    kcal: food.kcal,
    protein_g: food.protein_g,
    carb_g: food.carb_g,
    fat_g: food.fat_g,
    sugar_g: food.sugar_g,
    fiber_g: food.fiber_g,
    sodium_mg: food.sodium_mg,
  };
}

/** Dishes the item editor can switch to: My foods, then items logged in the last 14 days. */
export function useFoodCandidates(): FoodCandidate[] {
  const saved = useSavedFoods();
  const recent = useRecentMealsSince();
  return useMemo(
    () => [
      ...(saved.data ?? []).map((f): FoodCandidate => ({
        key: `mine:${f.id}`,
        name: f.name,
        source: 'mine',
        row: savedFoodRow(f),
      })),
      ...recentItems(recent.data ?? []).map((r): FoodCandidate => ({
        key: `recent:${r.item.id}`,
        name: r.item.name,
        source: 'recent',
        row: r.item,
      })),
    ],
    [saved.data, recent.data],
  );
}
