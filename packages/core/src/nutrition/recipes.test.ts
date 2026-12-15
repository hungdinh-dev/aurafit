import { builtinFoodById } from './foodDb';
import {
  GROCERY_AISLES,
  RECIPES,
  RECIPE_INGREDIENTS,
  marketAmount,
  recipeById,
  recipeCostVnd,
  recipeIngredientById,
  recipeNutrition,
  recipeTags,
  scaleRecipe,
} from './recipes';

describe('recipe ingredients', () => {
  it('have unique ids, a source, an aisle and plausible values', () => {
    const ids = new Set(RECIPE_INGREDIENTS.map((i) => i.id));
    expect(ids.size).toBe(RECIPE_INGREDIENTS.length);
    for (const i of RECIPE_INGREDIENTS) {
      expect(i.source.length).toBeGreaterThan(5);
      expect(GROCERY_AISLES).toContain(i.aisle);
      expect(i.per100.kcal).toBeGreaterThanOrEqual(0);
      expect(i.per100.kcal).toBeLessThanOrEqual(900);
      expect(i.priceVndPerKg).toBeGreaterThan(0);
      // Energy stays close to 4·P + 4·(C − fibre) + 2·fibre + 9·F (rounding explains small gaps).
      const { protein_g: p, carb_g: c, fat_g: f, fiber_g: fib } = i.per100;
      const atwater = 4 * p + 4 * (c - fib) + 2 * fib + 9 * f;
      expect(Math.abs(atwater - i.per100.kcal)).toBeLessThanOrEqual(Math.max(12, i.per100.kcal * 0.15));
    }
  });

  it('takes per-100 g values from the food database when mapped', () => {
    const oil = recipeIngredientById('dau-an')!;
    const food = builtinFoodById('dau-an')!;
    expect(oil.per100.kcal).toBeCloseTo((food.kcal / food.serving.grams) * 100, 5);
    expect(oil.source).toContain('foodDb');
  });
});

describe('recipes', () => {
  it('has a starter set of 12–20 recipes with valid ingredients and steps', () => {
    expect(RECIPES.length).toBeGreaterThanOrEqual(12);
    expect(RECIPES.length).toBeLessThanOrEqual(20);
    expect(new Set(RECIPES.map((r) => r.id)).size).toBe(RECIPES.length);
    for (const r of RECIPES) {
      expect(r.servings).toBeGreaterThan(0);
      expect(r.steps.length).toBeGreaterThan(0);
      for (const s of r.steps) {
        expect(s.vi.length).toBeGreaterThan(0);
        expect(s.en.length).toBeGreaterThan(0);
      }
      for (const i of r.ingredients) expect(recipeIngredientById(i.id)).not.toBeNull();
    }
  });

  it('computes nutrition from the ingredients (lemongrass chicken)', () => {
    const r = recipeById('ga-ap-chao-sa')!;
    const n = recipeNutrition(r);
    // 300 g raw breast (360 kcal, 67.5 g P) + 10 g oil (≈ 89 kcal) + aromatics, for 2 servings.
    expect(n.kcal).toBeGreaterThan(230);
    expect(n.kcal).toBeLessThan(270);
    expect(n.protein_g).toBeGreaterThan(33);
    expect(n.protein_g).toBeLessThan(37);
  });

  it('keeps every recipe consistent with 4/4/9', () => {
    for (const r of RECIPES) {
      const n = recipeNutrition(r);
      const atwater = 4 * n.protein_g + 4 * n.carb_g + 9 * n.fat_g;
      expect(Math.abs(atwater - n.kcal)).toBeLessThanOrEqual(Math.max(15, n.kcal * 0.12));
    }
  });

  it('derives tags from ingredients', () => {
    expect(recipeTags(recipeById('canh-chua-ca-loc')!)).toEqual(expect.arrayContaining(['meat', 'fish', 'cilantro']));
    expect(recipeTags(recipeById('canh-bi-do-tom')!)).toContain('shellfish');
    expect(recipeTags(recipeById('dau-hu-sot-ca-chua')!)).not.toContain('meat');
    expect(recipeTags(recipeById('bong-cai-luoc')!)).toEqual([]);
  });

  it('estimates a cost per serving', () => {
    for (const r of RECIPES) expect(recipeCostVnd(r)).toBeGreaterThan(0);
    // 150 g chicken at 95 000 ₫/kg ≈ 14 250 ₫ plus aromatics.
    const c = recipeCostVnd(recipeById('ga-ap-chao-sa')!);
    expect(c).toBeGreaterThan(14_000);
    expect(c).toBeLessThan(20_000);
  });
});

describe('scaling and market units', () => {
  it('scales ingredient grams with the servings', () => {
    const r = recipeById('ga-ap-chao-sa')!;
    const three = scaleRecipe(r, 3);
    const chicken = three.find((s) => s.ingredient.id === 'uc-ga')!;
    expect(chicken.grams).toBe(450);
    expect(chicken.market).toEqual({ qty: 3, unit: 'piece' });
  });

  it('uses spoons for liquids and half units for produce', () => {
    const fishSauce = recipeIngredientById('nuoc-mam')!;
    expect(marketAmount(fishSauce, 30)).toEqual({ qty: 2, unit: 'tbsp' });
    expect(marketAmount(fishSauce, 10)).toEqual({ qty: 2, unit: 'tsp' });
    const tomato = recipeIngredientById('ca-chua')!;
    expect(marketAmount(tomato, 180)).toEqual({ qty: 1.5, unit: 'fruit' });
    expect(marketAmount(recipeIngredientById('gung')!, 30)).toBeNull();
  });
});
