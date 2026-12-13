import { nutrition } from '@aurafit/core';

import {
  FOOD_TAGS,
  NUTRIENT_FILTERS,
  NUTRIENT_FILTER_KEYS,
  activeFilterCount,
  defaultFilters,
  exploreFoods,
  foodCategory,
  foodTags,
  hasUpperLimit,
  matchesFilters,
  nutrientFilterCount,
  servingValues,
  withCategory,
  withRange,
  withRangeOn,
  withTagToggled,
  type FoodFilters,
} from '../foodFilters';
import { builtinTrayFood } from '../foodSources';
import type { TrayFood } from '../tray';

const n = (over: Partial<nutrition.Nutrients>): nutrition.Nutrients => ({
  kcal: 0,
  protein_g: 0,
  carb_g: 0,
  fat_g: 0,
  sugar_g: 0,
  fiber_g: 0,
  sodium_mg: 0,
  ...over,
});

const food = (per: Partial<nutrition.Nutrients>, over: Partial<TrayFood> = {}): TrayFood => ({
  key: 'custom:1',
  source: 'custom',
  name: 'Món thử',
  per: n(per),
  serving: { qty: 1, unit: 'phần', grams: null },
  ...over,
});

const db = (id: string) => builtinTrayFood(nutrition.builtinFoodById(id)!, 'vi');

/** Filters with one range on. */
const only = (key: (typeof NUTRIENT_FILTER_KEYS)[number], low: number, high: number): FoodFilters =>
  withRange(defaultFilters(), key, low, high);

describe('defaults', () => {
  it('lists the six rows with their sliders (no glycemic index)', () => {
    expect(NUTRIENT_FILTER_KEYS).toEqual(['kcal', 'protein_g', 'carb_g', 'fat_g', 'sat_fat_g', 'fiber_g']);
    expect(NUTRIENT_FILTERS.kcal).toEqual({ min: 0, max: 1200, step: 10, unit: 'kcal' });
    expect(NUTRIENT_FILTERS.protein_g).toEqual({ min: 0, max: 80, step: 1, unit: 'g' });
    expect(NUTRIENT_FILTERS.carb_g).toEqual({ min: 0, max: 150, step: 1, unit: 'g' });
    expect(NUTRIENT_FILTERS.fat_g).toEqual({ min: 0, max: 60, step: 1, unit: 'g' });
    expect(NUTRIENT_FILTERS.sat_fat_g).toEqual({ min: 0, max: 20, step: 0.5, unit: 'g' });
    expect(NUTRIENT_FILTERS.fiber_g).toEqual({ min: 0, max: 20, step: 0.5, unit: 'g' });
  });

  it('starts with nothing on and full ranges', () => {
    const f = defaultFilters();
    expect(activeFilterCount(f)).toBe(0);
    for (const key of NUTRIENT_FILTER_KEYS) {
      expect(f.ranges[key]).toEqual({ on: false, low: NUTRIENT_FILTERS[key].min, high: NUTRIENT_FILTERS[key].max });
    }
    expect(matchesFilters(food({ kcal: 5000 }), f)).toBe(true);
  });

  it('returns a fresh object each time', () => {
    const a = defaultFilters();
    const b = withRange(a, 'kcal', 0, 200);
    expect(a.ranges.kcal.on).toBe(false);
    expect(b.ranges.kcal).toEqual({ on: true, low: 0, high: 200 });
    expect(defaultFilters()).toEqual(a);
  });
});

describe('activeFilterCount', () => {
  it('counts ranges that are on, tags and the food group', () => {
    let f = withRange(defaultFilters(), 'kcal', 0, 300);
    f = withRange(f, 'protein_g', 20, 80);
    expect(nutrientFilterCount(f)).toBe(2);
    f = withTagToggled(f, 'highFiber');
    f = withCategory(f, 'fruit');
    expect(activeFilterCount(f)).toBe(4);
    expect(nutrientFilterCount(f)).toBe(2);
  });

  it('a row turned off no longer counts but keeps its range', () => {
    const on = withRange(defaultFilters(), 'fat_g', 5, 15);
    const off = withRangeOn(on, 'fat_g', false);
    expect(activeFilterCount(off)).toBe(0);
    expect(off.ranges.fat_g).toEqual({ on: false, low: 5, high: 15 });
    expect(withRangeOn(off, 'fat_g', true).ranges.fat_g).toEqual({ on: true, low: 5, high: 15 });
  });
});

describe('withRange / withTagToggled', () => {
  it('clamps to the slider and orders low ≤ high', () => {
    expect(withRange(defaultFilters(), 'kcal', -50, 5000).ranges.kcal).toEqual({ on: true, low: 0, high: 1200 });
    expect(withRange(defaultFilters(), 'kcal', 400, 100).ranges.kcal).toEqual({ on: true, low: 100, high: 400 });
  });

  it('toggles tags and keeps them in FOOD_TAGS order', () => {
    let f = withTagToggled(defaultFilters(), 'highFiber');
    f = withTagToggled(f, 'highProtein');
    expect(f.tags).toEqual(['highProtein', 'highFiber']);
    expect(withTagToggled(f, 'highProtein').tags).toEqual(['highFiber']);
  });
});

describe('matchesFilters – ranges', () => {
  it('includes both bounds', () => {
    const f = only('kcal', 100, 200);
    expect(matchesFilters(food({ kcal: 100 }), f)).toBe(true);
    expect(matchesFilters(food({ kcal: 200 }), f)).toBe(true);
    expect(matchesFilters(food({ kcal: 99 }), f)).toBe(false);
    expect(matchesFilters(food({ kcal: 201 }), f)).toBe(false);
  });

  it('keeps 0-kcal foods while the range starts at 0', () => {
    expect(matchesFilters(food({ kcal: 0 }), only('kcal', 0, 50))).toBe(true);
    expect(matchesFilters(food({ kcal: 0 }), only('kcal', 10, 50))).toBe(false);
  });

  it('has no upper limit when the range reaches the end of the slider', () => {
    expect(hasUpperLimit('kcal', 1200)).toBe(false);
    expect(hasUpperLimit('kcal', 1190)).toBe(true);
    expect(matchesFilters(food({ kcal: 1800 }), only('kcal', 600, 1200))).toBe(true);
    expect(matchesFilters(food({ kcal: 1800 }), only('kcal', 600, 1190))).toBe(false);
    expect(matchesFilters(food({ protein_g: 95 }), only('protein_g', 30, 80))).toBe(true);
  });

  it('works on half steps (fiber, saturated fat)', () => {
    const f = only('fiber_g', 2.5, 5);
    expect(matchesFilters(food({ fiber_g: 2.5 }), f)).toBe(true);
    expect(matchesFilters(food({ fiber_g: 5 }), f)).toBe(true);
    expect(matchesFilters(food({ fiber_g: 5.1 }), f)).toBe(false);
  });

  it('needs every range that is on', () => {
    const f = withRange(only('kcal', 0, 500), 'protein_g', 20, 80);
    expect(matchesFilters(food({ kcal: 400, protein_g: 25 }), f)).toBe(true);
    expect(matchesFilters(food({ kcal: 400, protein_g: 10 }), f)).toBe(false);
    expect(matchesFilters(food({ kcal: 600, protein_g: 25 }), f)).toBe(false);
  });

  it('ignores ranges that are off', () => {
    const f = withRangeOn(only('kcal', 0, 100), 'kcal', false);
    expect(matchesFilters(food({ kcal: 900 }), f)).toBe(true);
  });
});

describe('matchesFilters – saturated fat', () => {
  const known = food({ fat_g: 10 }, { perExtras: { sat_fat_g: 3, cholesterol_mg: null, caffeine_mg: null, alcohol_g: null } });
  const unknownExtras = food({ fat_g: 10 }, { perExtras: nutrition.unknownExtras() });
  const noExtras = food({ fat_g: 10 });

  it('filters foods with a known value', () => {
    expect(matchesFilters(known, only('sat_fat_g', 0, 3))).toBe(true);
    expect(matchesFilters(known, only('sat_fat_g', 0, 2.5))).toBe(false);
  });

  it('hides foods whose saturated fat is unknown while the row is on – even for the full range', () => {
    expect(servingValues(unknownExtras).sat_fat_g).toBeNull();
    expect(servingValues(noExtras).sat_fat_g).toBeNull();
    expect(matchesFilters(unknownExtras, only('sat_fat_g', 0, 20))).toBe(false);
    expect(matchesFilters(noExtras, only('sat_fat_g', 0, 20))).toBe(false);
    expect(matchesFilters(noExtras, defaultFilters())).toBe(true);
  });

  it('sums a combo strictly: one unknown part makes it unknown', () => {
    const part = (sat: number | null) => ({
      name: 'part',
      per: n({ kcal: 100, fat_g: 5 }),
      perExtras: { sat_fat_g: sat, cholesterol_mg: null, caffeine_mg: null, alcohol_g: null },
    });
    const combo = (parts: ReturnType<typeof part>[]) =>
      food({ kcal: 100 * parts.length, fat_g: 5 * parts.length }, { source: 'mine', key: 'mine:c', parts });
    expect(servingValues(combo([part(1), part(1.5)])).sat_fat_g).toBe(2.5);
    expect(matchesFilters(combo([part(1), part(1.5)]), only('sat_fat_g', 2.5, 5))).toBe(true);
    expect(servingValues(combo([part(1), part(null)])).sat_fat_g).toBeNull();
    expect(matchesFilters(combo([part(1), part(null)]), only('sat_fat_g', 0, 20))).toBe(false);
  });
});

describe('combos', () => {
  it('use the sum of their parts for one serving', () => {
    const combo = food(
      { kcal: 999 }, // ignored: a combo is its parts
      {
        source: 'mine',
        key: 'mine:c',
        serving: null,
        parts: [
          { name: 'Cơm', per: n({ kcal: 200, protein_g: 4, fiber_g: 1 }) },
          { name: 'Ức gà', per: n({ kcal: 165, protein_g: 31, fiber_g: 0 }) },
          { name: 'Rau', per: n({ kcal: 30, protein_g: 2, fiber_g: 4 }) },
        ],
      },
    );
    expect(servingValues(combo)).toMatchObject({ kcal: 395, protein_g: 37, fiber_g: 5 });
    expect(foodTags(combo)).toEqual(['highProtein', 'highFiber']);
    expect(matchesFilters(combo, only('kcal', 300, 400))).toBe(true);
  });
});

describe('foodTags', () => {
  it('high protein needs ≥ 15 g AND ≥ 25 % of kcal from protein (inclusive)', () => {
    expect(foodTags(food({ kcal: 240, protein_g: 15 }))).toEqual(['highProtein']); // 60 / 240 = 25 %
    expect(foodTags(food({ kcal: 250, protein_g: 15 }))).toEqual([]); // 24 %
    expect(foodTags(food({ kcal: 56, protein_g: 14 }))).toEqual(['lowCalorie']); // 100 % but < 15 g
  });

  it('low calorie is ≤ 150 kcal, 0 kcal included', () => {
    expect(foodTags(food({ kcal: 150 }))).toEqual(['lowCalorie']);
    expect(foodTags(food({ kcal: 151 }))).toEqual([]);
    expect(foodTags(food({ kcal: 0 }))).toEqual(['lowCalorie']);
  });

  it('a 0-kcal food never divides by zero', () => {
    expect(foodTags(food({ kcal: 0, protein_g: 20 }))).toEqual(['highProtein', 'lowCalorie']);
  });

  it('high fiber is ≥ 5 g', () => {
    expect(foodTags(food({ kcal: 300, fiber_g: 5 }))).toEqual(['highFiber']);
    expect(foodTags(food({ kcal: 300, fiber_g: 4.9 }))).toEqual([]);
  });

  it('keeps the FOOD_TAGS order', () => {
    expect(foodTags(food({ kcal: 120, protein_g: 20, fiber_g: 6 }))).toEqual([...FOOD_TAGS]);
  });

  it('tags database foods per serving', () => {
    expect(foodTags(db('uc-ga'))).toContain('highProtein'); // 100 g: 165 kcal, 31 g protein
    expect(foodTags(db('pho-bo'))).not.toContain('highProtein'); // 28 g · 112 of 450 kcal = 24.9 %
    expect(foodTags(db('com-trang'))).toEqual([]); // 195 kcal, 4 g protein
  });
});

describe('matchesFilters – tags and food group', () => {
  it('needs every selected tag', () => {
    let f = withTagToggled(defaultFilters(), 'highProtein');
    expect(matchesFilters(food({ kcal: 120, protein_g: 20 }), f)).toBe(true);
    expect(matchesFilters(food({ kcal: 400, protein_g: 5 }), f)).toBe(false);
    f = withTagToggled(f, 'highFiber');
    expect(matchesFilters(food({ kcal: 120, protein_g: 20 }), f)).toBe(false);
    expect(matchesFilters(food({ kcal: 120, protein_g: 20, fiber_g: 5 }), f)).toBe(true);
  });

  it('keeps only foods of the picked group; foods without a known group are hidden', () => {
    const fruit = withCategory(defaultFilters(), 'fruit');
    const fruits = exploreFoods('vi').filter((x) => matchesFilters(x, fruit));
    expect(fruits.length).toBe(nutrition.foodsInCategory('fruit').length);
    expect(fruits.every((x) => foodCategory(x) === 'fruit')).toBe(true);
    expect(matchesFilters(food({ kcal: 50 }), fruit)).toBe(false);
    expect(matchesFilters(food({ kcal: 50 }, { source: 'recent', builtinId: nutrition.foodsInCategory('fruit')[0]!.id }), fruit)).toBe(true);
  });
});

describe('exploreFoods', () => {
  it('lists the whole database as tray foods', () => {
    const all = exploreFoods('en');
    expect(all.length).toBe(nutrition.FOOD_DB.length);
    expect(all[0]!.key).toBe(`db:${nutrition.FOOD_DB[0]!.id}`);
    expect(all[0]!.name).toBe(nutrition.FOOD_DB[0]!.nameEn);
  });
});
