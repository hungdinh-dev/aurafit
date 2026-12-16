import { energySplit, labelRows, vddCode } from '../foodLabel';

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
