/**
 * Shopping list of a meal plan (PLN-05 "Danh sách đi chợ"): the ingredients of every home-cooked
 * item of the week, summed per ingredient and grouped by aisle (quầy). Shared meals (dinner) are
 * cooked for the household – the user's portion plus one serving per other person
 * (`householdServings`). Dishes eaten out are not bought; built-in foods bought as they are
 * (yogurt, whey, fruit, nuts) are listed as themselves.
 */
import { builtinFoodById, type BuiltinFood, type FoodCategory } from './foodDb';
import { foodAsIngredients, householdServings, planDish, type PlanItem } from './mealPlan';
import {
  GROCERY_AISLES,
  marketAmount,
  recipeById,
  recipeIngredientById,
  type GroceryAisle,
  type MarketAmount,
  type RecipeIngredient,
} from './recipes';
import type { MealSlot } from './types';
import type { LocalDate } from '../time';

export interface GroceryUse {
  date: LocalDate;
  slot: MealSlot;
  /** `food:<id>` / `recipe:<id>` of the planned dish. */
  dishKey: string;
  name: string;
  nameEn: string;
}

export interface GroceryLine {
  /** Stable key for the "bought / at home" marks: `ing:<ingredient id>` or `food:<food id>`. */
  key: string;
  name: string;
  nameEn: string;
  aisle: GroceryAisle;
  /** Total grams (ml for liquids). */
  grams: number;
  liquid: boolean;
  /** Ingredient lines: the amount in market units, when there is one. */
  market: MarketAmount | null;
  /** Food lines: the food and how many of its servings ("3 hộp"). */
  food: BuiltinFood | null;
  servings: number | null;
  /** Estimated cost, VND (null = no price data). */
  costVnd: number | null;
  /** Dishes that need it (one entry per planned item). */
  uses: GroceryUse[];
}

export interface GroceryList {
  lines: GroceryLine[];
  /** Planned items eaten out (nothing to buy). */
  eatOutCount: number;
  /** Σ of the known line costs, VND. */
  totalCostVnd: number;
}

const FOOD_AISLE: Partial<Record<FoodCategory, GroceryAisle>> = {
  fruit: 'produce',
  vegetable: 'produce',
  dairyGym: 'dairy',
  snack: 'dry',
  protein: 'meat',
  condiment: 'spice',
  drink: 'other',
};

const round = (x: number) => Math.round(x);

/** Builds the list from the plan's items, in aisle order, then by name. */
export function groceryList(items: readonly PlanItem[], options: { people: number }): GroceryList {
  const lines = new Map<string, GroceryLine>();
  let eatOutCount = 0;

  const addIngredient = (ing: RecipeIngredient, grams: number, use: GroceryUse) => {
    const key = `ing:${ing.id}`;
    const line =
      lines.get(key) ??
      ({
        key,
        name: ing.name,
        nameEn: ing.nameEn,
        aisle: ing.aisle,
        grams: 0,
        liquid: ing.liquid,
        market: null,
        food: null,
        servings: null,
        costVnd: 0,
        uses: [],
      } satisfies GroceryLine);
    line.grams += grams;
    line.uses.push(use);
    lines.set(key, line);
  };

  for (const it of items) {
    const dish = planDish(it.ref);
    if (!dish) continue;
    const use: GroceryUse = { date: it.date, slot: it.slot, dishKey: dish.key, name: dish.name, nameEn: dish.nameEn };
    if (dish.eatOut) {
      eatOutCount++;
      continue;
    }
    const servings = householdServings(it.slot, it.servings, options.people);
    if (it.ref.kind === 'recipe') {
      const recipe = recipeById(it.ref.id);
      if (!recipe) continue;
      for (const { id, grams } of recipe.ingredients) {
        const ing = recipeIngredientById(id);
        if (ing) addIngredient(ing, (grams * servings) / recipe.servings, use);
      }
      continue;
    }
    const parts = foodAsIngredients(it.ref.id);
    if (parts) {
      for (const p of parts) {
        const ing = recipeIngredientById(p.id);
        if (ing) addIngredient(ing, p.grams * servings, use);
      }
      continue;
    }
    const food = builtinFoodById(it.ref.id);
    if (!food) continue;
    const key = `food:${food.id}`;
    const line =
      lines.get(key) ??
      ({
        key,
        name: food.name,
        nameEn: food.nameEn,
        aisle: FOOD_AISLE[food.category] ?? 'other',
        grams: 0,
        liquid: !!food.serving.liquid,
        market: null,
        food,
        servings: 0,
        costVnd: null,
        uses: [],
      } satisfies GroceryLine);
    line.grams += food.serving.grams * servings;
    line.servings = (line.servings ?? 0) + servings;
    line.uses.push(use);
    lines.set(key, line);
  }

  let totalCostVnd = 0;
  const out = [...lines.values()].map((line) => {
    if (line.key.startsWith('ing:')) {
      const ing = recipeIngredientById(line.key.slice(4))!;
      const grams = Math.max(1, round(line.grams));
      const cost = Math.round((ing.priceVndPerKg * line.grams) / 1000 / 100) * 100;
      totalCostVnd += cost;
      return { ...line, grams, market: marketAmount(ing, line.grams), costVnd: cost };
    }
    return { ...line, grams: Math.max(1, round(line.grams)), servings: line.servings == null ? null : Math.round(line.servings * 100) / 100 };
  });
  out.sort((a, b) => GROCERY_AISLES.indexOf(a.aisle) - GROCERY_AISLES.indexOf(b.aisle) || a.name.localeCompare(b.name, 'vi'));
  return { lines: out, eatOutCount, totalCostVnd };
}

/** Plain-text list to share or copy: a title line, then "- Rau muống: 1 bó (400 g)" per line. */
export function groceryShareText(
  title: string,
  lines: readonly { name: string; amount: string }[],
): string {
  return [title, ...lines.map((l) => `- ${l.name}: ${l.amount}`)].join('\n');
}
