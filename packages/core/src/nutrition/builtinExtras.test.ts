import { builtinExtras, builtinExtrasSources, UNKNOWN_EXTRAS } from './builtinExtras';
import { FOOD_DB } from './foodDb';
import { FOOD_EXTRAS, INGREDIENT_REFS } from './foodExtras';

describe('built-in food extras', () => {
  it('every food has a recipe and every recipe a food', () => {
    const ids = new Set(FOOD_DB.map((f) => f.id));
    for (const f of FOOD_DB) expect(FOOD_EXTRAS[f.id]).toBeDefined();
    for (const id of Object.keys(FOOD_EXTRAS)) expect(ids.has(id)).toBe(true);
  });

  it('recipes only use known ingredients, positive grams', () => {
    for (const [id, r] of Object.entries(FOOD_EXTRAS)) {
      for (const [key, grams] of r.parts) {
        expect([id, key in INGREDIENT_REFS]).toEqual([id, true]);
        expect(grams).toBeGreaterThan(0);
      }
    }
  });

  it('every ingredient cites a source with a link', () => {
    for (const ref of Object.values(INGREDIENT_REFS)) {
      expect(ref.source).toMatch(/\S/);
      expect(ref.url).toMatch(/^https:\/\//);
      expect(ref.per100.sat_fat_g).toBeLessThanOrEqual(ref.per100.fat_g + 0.01);
    }
  });

  it("a recipe's fat stays close to the food's fat", () => {
    for (const f of FOOD_DB) {
      const fat = FOOD_EXTRAS[f.id]!.parts.reduce((s, [k, g]) => s + (INGREDIENT_REFS[k].per100.fat_g * g) / 100, 0);
      // Trace fat of drinks (coffee, cola) is below the food's rounding.
      expect([f.id, fat <= f.fat_g * 1.15 + 1]).toEqual([f.id, true]);
    }
  });

  it('computes egg cholesterol and coffee caffeine from the refs', () => {
    const egg = FOOD_DB.find((f) => f.id === 'trung-luoc')!;
    expect(builtinExtras(egg).cholesterol_mg).toBeCloseTo(186, 0);
    const duck = FOOD_DB.find((f) => f.id === 'trung-vit-luoc')!;
    expect(builtinExtras(duck).cholesterol_mg).toBeCloseTo(619, 0); // 884 mg/100 g × 70 g (USDA #172189)
    expect(builtinExtras(duck).sat_fat_g).toBeCloseTo(2.6, 1);
    const coffee = FOOD_DB.find((f) => f.id === 'ca-phe-den')!;
    expect(builtinExtras(coffee).caffeine_mg).toBeGreaterThan(50);
    const rice = FOOD_DB.find((f) => f.id === 'com-trang')!;
    expect(builtinExtras(rice)).toEqual({ sat_fat_g: 0, cholesterol_mg: 0, caffeine_mg: 0, alcohol_g: 0 });
    const beer = FOOD_DB.find((f) => f.id === 'bia')!;
    expect(builtinExtras(beer).alcohol_g).toBe(beer.alcohol_g);
  });

  it('unknown foods stay unknown, not 0', () => {
    for (const id of UNKNOWN_EXTRAS) {
      const food = FOOD_DB.find((f) => f.id === id)!;
      expect(builtinExtras(food).cholesterol_mg).toBeNull();
    }
    expect(builtinExtrasSources('trung-luoc')[0]).toMatchObject({ grams: 50 });
  });
});
