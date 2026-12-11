/**
 * Extras (saturated fat, cholesterol, caffeine, alcohol) of a built-in food, computed from the
 * sourced recipe in `foodExtras.ts`: Σ grams × value per 100 g / 100 for every listed ingredient.
 * A recipe with no parts means the food carries none of them (plain rice, vegetables, beer…);
 * foods listed in `UNKNOWN_EXTRAS` have no sourced data and stay unknown. Alcohol comes from
 * the food database itself (`BuiltinFood.alcohol_g`).
 */
import { toExtras, unknownExtras, type ExtraNutrients } from './extras';
import { FOOD_EXTRAS, INGREDIENT_REFS, type IngredientKey } from './foodExtras';
import type { BuiltinFood } from './foodDb';

/** No source found for these (see the note in FOOD_EXTRAS): saturated fat / cholesterol / caffeine unknown. */
export const UNKNOWN_EXTRAS: ReadonlySet<string> = new Set(['sau-rieng']);

export function builtinExtras(food: Pick<BuiltinFood, 'id' | 'alcohol_g'>): ExtraNutrients {
  const alcohol = food.alcohol_g ?? 0;
  const recipe = FOOD_EXTRAS[food.id];
  if (!recipe || UNKNOWN_EXTRAS.has(food.id)) return { ...unknownExtras(), alcohol_g: alcohol };
  let sat = 0;
  let chol = 0;
  let caf = 0;
  for (const [key, grams] of recipe.parts) {
    const ref = INGREDIENT_REFS[key as IngredientKey].per100 as {
      sat_fat_g: number;
      cholesterol_mg: number;
      caffeine_mg?: number;
    };
    sat += (ref.sat_fat_g * grams) / 100;
    chol += (ref.cholesterol_mg * grams) / 100;
    caf += ((ref.caffeine_mg ?? 0) * grams) / 100;
  }
  return toExtras({ sat_fat_g: sat, cholesterol_mg: chol, caffeine_mg: caf, alcohol_g: alcohol });
}

/** The sourced ingredients of a food's recipe (for the "where does this number come from" view). */
export function builtinExtrasSources(foodId: string): { label: string; source: string; url: string; grams: number }[] {
  const recipe = FOOD_EXTRAS[foodId];
  if (!recipe) return [];
  return recipe.parts.map(([key, grams]) => {
    const ref = INGREDIENT_REFS[key as IngredientKey];
    return { label: ref.label, source: ref.source, url: ref.url, grams };
  });
}
