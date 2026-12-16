import { FOOD_DB } from './foodDb';
import { goalFit, guessFoodProfile, scoreBand, scoreFood } from './foodScore';

const duckEgg = { kcal: 130, protein_g: 9, carb_g: 1, fat_g: 9.6, fiber_g: 0, sugar_g: 0.7, sodium_mg: 102 };

describe('guessFoodProfile', () => {
  it.each([
    ['Trứng vịt luộc', null, null, 'whole', 'boiled'],
    ['Mì tôm (1 gói)', null, null, 'ultra', null],
    ['Gà rán', null, null, 'homeCooked', 'deepFried'],
    ['Phở bò tái', null, null, 'homeCooked', 'boiled'],
    ['Rau muống xào tỏi', null, null, 'homeCooked', 'oily'],
    ['Coca-Cola (lon)', 'drink', null, 'ultra', 'raw'],
    ['Chuối tiêu', 'fruit', null, 'whole', 'raw'],
    ['Giò lụa', null, null, 'processed', null],
    ['Thịt bò thăn', null, 'ingredient', 'whole', null],
    ['Bánh bèo · Hải Phòng', null, 'dish', 'homeCooked', null],
    ['Vịt quay', null, null, 'homeCooked', 'oily'],
    ['Rượu vang', 'drink', null, 'processed', 'raw'],
  ] as const)('%s', (name, category, kind, processing, cooking) => {
    expect(guessFoodProfile({ name, category, kind })).toEqual({ processing, cooking });
  });

  it('gives every built-in food a profile', () => {
    for (const food of FOOD_DB) {
      const p = guessFoodProfile({ name: food.name, category: food.category });
      expect(['whole', 'homeCooked', 'processed', 'ultra']).toContain(p.processing);
    }
  });
});

describe('scoreFood', () => {
  it('duck egg, 1 egg 70 g = 67 Khá (canvas example)', () => {
    const s = scoreFood({ n: duckEgg, satFat_g: 2.6, grams: 70, profile: guessFoodProfile({ name: 'Trứng vịt luộc' }) })!;
    expect(s).toMatchObject({ nutrition: 32, processing: 20, cooking: 10, satiety: 5, total: 67, band: 'fair' });
    expect(s.reasons.map((r) => r.key)).toEqual(['proteinHigh', 'satFatHigh']);
  });

  it('does not depend on the amount', () => {
    const double = Object.fromEntries(Object.entries(duckEgg).map(([k, v]) => [k, v * 2])) as typeof duckEgg;
    const profile = guessFoodProfile({ name: 'Trứng vịt luộc' });
    expect(scoreFood({ n: double, satFat_g: 5.2, grams: 140, profile })!.total).toBe(scoreFood({ n: duckEgg, satFat_g: 2.6, grams: 70, profile })!.total);
  });

  it('unknown nutrients score 0 and are listed; no protein or sodium gives no score', () => {
    const profile = { processing: 'homeCooked', cooking: null } as const;
    const one = scoreFood({ n: duckEgg, satFat_g: null, grams: null, profile })!;
    expect(one.missing).toEqual(['sat_fat_g']);
    expect(one.satiety).toBe(5);
    expect(one.cooking).toBe(5);
    // A Viện Dinh dưỡng dish: no sugar, saturated fat or fiber, still scored on what is known.
    const vdd = scoreFood({ n: duckEgg, satFat_g: null, missing: ['fiber_g', 'sugar_g'], grams: 70, profile })!;
    expect(vdd.missing).toEqual(['fiber_g', 'sugar_g', 'sat_fat_g']);
    expect(vdd.reasons.map((r) => r.key)).toEqual(['proteinHigh']);
    expect(scoreFood({ n: duckEgg, satFat_g: 2.6, missing: ['sodium_mg'], grams: 70, profile })).toBeNull();
    expect(scoreFood({ n: duckEgg, satFat_g: 2.6, missing: ['protein_g'], grams: 70, profile })).toBeNull();
  });

  it('salty, sugary, fried snack ends up in Nên hạn chế', () => {
    const n = { kcal: 500, protein_g: 5, carb_g: 60, fat_g: 27, fiber_g: 1, sugar_g: 35, sodium_mg: 1800 };
    const s = scoreFood({ n, satFat_g: 12, grams: 100, profile: { processing: 'ultra', cooking: 'deepFried' } })!;
    expect(s.nutrition).toBe(0);
    expect(s.total).toBe(0);
    expect(s.band).toBe('limit');
  });

  it('near-zero energy foods are judged on salt only', () => {
    const soy = { kcal: 3, protein_g: 0.7, carb_g: 0, fat_g: 0, fiber_g: 0, sugar_g: 0, sodium_mg: 590 };
    const s = scoreFood({ n: soy, satFat_g: 0, grams: 5, profile: { processing: 'processed', cooking: null } })!;
    expect(s.reasons).toEqual([{ key: 'sodiumHigh', points: -10, value: 590 }]);
  });

  it('bands', () => {
    expect([85, 70, 45, 10].map(scoreBand)).toEqual(['good', 'fair', 'average', 'limit']);
  });
});

describe('goalFit', () => {
  const base = { targetKcal: 2000, targetProtein_g: 140, slot: 'breakfast', slotKcal: 0, slotProtein_g: 0, proteinFocus: true } as const;
  it('fits a breakfast and reports protein still missing', () => {
    expect(goalFit({ ...base, kcal: 130, protein_g: 9 })).toEqual({ level: 'fits', mealKcal: 500, leftKcal: 370, proteinShort_g: 26 });
  });
  it('consider up to 115 %, over above', () => {
    expect(goalFit({ ...base, kcal: 560, protein_g: 0 }).level).toBe('consider');
    expect(goalFit({ ...base, kcal: 600, protein_g: 0 }).level).toBe('over');
  });
  it('no protein line without a protein focus', () => {
    expect(goalFit({ ...base, proteinFocus: false, kcal: 100, protein_g: 5 }).proteinShort_g).toBeNull();
  });
});
