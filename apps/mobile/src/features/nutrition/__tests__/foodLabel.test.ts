import { energySplit, foodPhotoKey, foodProfileOf, itemWater, labelRows, scoreItem, vddCode } from '../foodLabel';

const n = { kcal: 130, protein_g: 9, carb_g: 1, fat_g: 9.6, fiber_g: 0, sugar_g: 0.7, sodium_mg: 102 };

test('energy split adds up to about 100 and skips unknown macros', () => {
  const s = energySplit(n);
  expect(s).toEqual({ protein: 28, carb: 3, fat: 68 });
  expect(energySplit(n, ['carb_g']).carb).toBeNull();
  expect(energySplit({ ...n, protein_g: 0, carb_g: 0, fat_g: 0 }, ['protein_g', 'carb_g', 'fat_g'])).toEqual({ protein: null, carb: null, fat: null });
});

test('label rows keep unknown values null and add caffeine only when present', () => {
  const rows = labelRows(n, { sat_fat_g: 2.6, cholesterol_mg: 619, caffeine_mg: null, alcohol_g: null }, ['sugar_g']);
  expect(rows.map((r) => r.key)).toEqual(['kcal', 'carb_g', 'sugar_g', 'fiber_g', 'protein_g', 'fat_g', 'sat_fat_g', 'cholesterol_mg', 'sodium_mg']);
  expect(rows.find((r) => r.key === 'sugar_g')?.value).toBeNull();
  expect(rows.find((r) => r.key === 'sat_fat_g')).toMatchObject({ value: 2.6, level: 1 });
  expect(labelRows(n, null).find((r) => r.key === 'cholesterol_mg')?.value).toBeNull();
  expect(labelRows(n, { sat_fat_g: 0, cholesterol_mg: 0, caffeine_mg: 95, alcohol_g: null }).at(-1)).toMatchObject({ key: 'caffeine_mg', value: 95 });
});

test('VDD code from the catalog id', () => {
  expect(vddCode('vdd:dish:HAP-211054')).toBe('HAP-211054');
  expect(vddCode('vdd:ingredient:10001')).toBe('10001');
  expect(vddCode('trung-vit-luoc')).toBeNull();
});

describe('food detail helpers', () => {
  const egg = {
    key: 'db:trung-vit-luoc', source: 'builtin' as const, name: 'Trứng vịt luộc', builtinId: 'trung-vit-luoc',
    per: n, perExtras: { sat_fat_g: 2.6, cholesterol_mg: 619, caffeine_mg: null, alcohol_g: null },
    serving: { qty: 1, unit: 'quả', unitEn: 'egg', grams: 70 },
  };

  test('score of the duck egg is the same for 1 egg and 140 g', () => {
    expect(scoreItem({ food: egg, mode: 'serving', amount: 1 })?.total).toBe(67);
    expect(scoreItem({ food: egg, mode: 'gram', amount: 140 })?.total).toBe(67);
  });

  test('profile uses the built-in category and the VDD kind', () => {
    expect(foodProfileOf(egg)).toEqual({ processing: 'whole', cooking: 'boiled' });
    expect(foodProfileOf({ ...egg, name: 'Thịt bò thăn', builtinId: 'vdd:ingredient:7001' }).processing).toBe('whole');
  });

  test('photo key: only the user\'s own foods (library foods follow the system picture)', () => {
    expect(foodPhotoKey(egg)).toBeNull();
    expect(foodPhotoKey({ ...egg, savedFood: { id: 'abc', use_count: 1 } })).toBeNull();
    expect(foodPhotoKey({ ...egg, builtinId: null, savedFood: { id: 'abc', use_count: 1 } })).toBe('mine:abc');
    expect(foodPhotoKey({ ...egg, builtinId: null })).toBeNull();
  });

  test('water scales with the portion', () => {
    const per100 = { ...egg, water_g: 72, serving: { qty: 100, unit: 'g', unitEn: 'g', grams: 100 } };
    expect(itemWater({ food: per100, mode: 'gram', amount: 150 })).toBeCloseTo(108);
    expect(itemWater({ food: egg, mode: 'serving', amount: 1 })).toBeNull();
  });
});
