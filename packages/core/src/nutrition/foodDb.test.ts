import { FOOD_CATEGORIES, FOOD_DB, builtinFoodById, foodsInCategory, isFoodCategory } from './foodDb';
import { NUTRIENT_KEYS } from './types';

describe('built-in food database', () => {
  it('has at least 150 foods with unique, url-safe ids', () => {
    expect(FOOD_DB.length).toBeGreaterThanOrEqual(150);
    const ids = FOOD_DB.map((f) => f.id);
    expect(new Set(ids).size).toBe(ids.length);
    for (const id of ids) expect(id).toMatch(/^[a-z0-9]+(-[a-z0-9]+)*$/);
  });

  it('has unique Vietnamese names', () => {
    const names = FOOD_DB.map((f) => f.name.toLowerCase());
    expect(new Set(names).size).toBe(names.length);
  });

  it('covers every category with several foods', () => {
    for (const c of FOOD_CATEGORIES) expect(foodsInCategory(c).length).toBeGreaterThanOrEqual(10);
  });

  it.each(FOOD_DB.map((f) => [f.id, f] as const))('%s has a sane serving and nutrients', (_id, f) => {
    expect(f.name.trim()).not.toBe('');
    expect(f.nameEn.trim()).not.toBe('');
    expect(isFoodCategory(f.category)).toBe(true);
    expect(f.serving.qty).toBeGreaterThan(0);
    expect(f.serving.unit.trim()).not.toBe('');
    expect(f.serving.grams).toBeGreaterThan(0);
    expect(f.serving.grams).toBeLessThanOrEqual(1000);
    for (const k of NUTRIENT_KEYS) {
      expect(Number.isFinite(f[k])).toBe(true);
      expect(f[k]).toBeGreaterThanOrEqual(0);
    }
    expect(f.kcal).toBeLessThanOrEqual(1200);
    expect(f.sugar_g).toBeLessThanOrEqual(f.carb_g + 0.01);
    expect(f.fiber_g).toBeLessThanOrEqual(f.carb_g + 0.01);
    // Macro mass cannot exceed the serving weight.
    expect(f.protein_g + f.carb_g + f.fat_g).toBeLessThanOrEqual(f.serving.grams);
  });

  it.each(FOOD_DB.map((f) => [f.id, f] as const))('%s: kcal ≈ 4P + 4C + 9F (+ 7 alcohol)', (_id, f) => {
    const atwater = 4 * f.protein_g + 4 * f.carb_g + 9 * f.fat_g + 7 * (f.alcohol_g ?? 0);
    expect(Math.abs(f.kcal - atwater)).toBeLessThanOrEqual(Math.max(0.15 * f.kcal, 20));
  });

  it('finds foods by id', () => {
    expect(builtinFoodById('pho-bo')?.name).toBe('Phở bò');
    expect(builtinFoodById('nope')).toBeNull();
    expect(builtinFoodById(null)).toBeNull();
  });

  it('has the staples users look for first', () => {
    for (const id of ['pho-bo', 'com-trang', 'com-tam-suon', 'banh-mi-thit', 'uc-ga', 'trung-luoc', 'ca-phe-sua-da', 'tra-sua-tran-chau', 'whey', 'chuoi', 'bia']) {
      expect(builtinFoodById(id)).not.toBeNull();
    }
  });
});
