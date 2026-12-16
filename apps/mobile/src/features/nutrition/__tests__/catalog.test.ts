import { catalogIndex, catalogSchema, dishGrams, findCatalog, regionOf } from '../catalog';
import snapshot from '../catalog.snapshot.json';
import { defaultFilters, matchesFilters } from '../foodFilters';
import { canUseGrams, defaultItem, itemNutrients, trayToMealItems, type PortionLabels } from '../tray';

const labels: PortionLabels = { lang:'vi', decimal:',', unitLabel: () => 'phần' };
const rows = catalogSchema.parse(snapshot);
test('published ids are unique and energy is required', () => {
  expect(rows).toHaveLength(1905);
  expect(catalogSchema.safeParse([rows[0], rows[0]]).success).toBe(false);
  expect(catalogSchema.safeParse([{...rows[0], kcal:null}]).success).toBe(false);
});
test('a VDD serving has no inferred grams and preserves missing nutrient markers', () => {
  const food = findCatalog(rows,'mu tat',labels).dishes[0]!;
  expect(food.name).toBe('Mù tạt');
  expect(canUseGrams(food)).toBe(false);
  const item = defaultItem(food);
  expect(itemNutrients({...item,amount:0.5}).kcal).toBe(18);
  expect(trayToMealItems([item],labels)[0]!.clarifications).toEqual(expect.arrayContaining([
    expect.objectContaining({questionId:'food.missing',optionId:expect.stringContaining('sugar_g')}),
    expect.objectContaining({questionId:'food.db',optionId:food.key}),
  ]));
});
test('100 g ingredient scales by weight', () => {
  const food=findCatalog(rows,'sua bo tuoi',labels).ingredients[0]!;
  expect(defaultItem(food)).toMatchObject({mode:'gram',amount:100});
  expect(itemNutrients({...defaultItem(food),amount:150}).kcal).toBe(111);
});

test('unknown fiber is not a measured zero', () => {
  const food = findCatalog(rows,'mu tat',labels).dishes[0]!;
  const filters = defaultFilters();
  const ranges = { ...filters.ranges, fiber_g: { ...filters.ranges.fiber_g, on:true, low:0, high:2 } };
  expect(matchesFilters({ ...food, missing:['fiber_g'], per:{...food.per,fiber_g:0} },{...filters,ranges})).toBe(false);
});

test('missing is distinct from measured zero, including during logging', () => {
  const foods = findCatalog(rows, 'nuoc mia', labels).dishes;
  const missing = foods.find(f => f.key === 'vdd:dish:HAN-123033')!;
  const zero = foods.find(f => f.key === 'vdd:dish:VPF-000468')!;
  expect(missing.name).not.toBe(zero.name);
  expect(missing.missing).toContain('protein_g');
  expect(zero.missing).not.toContain('protein_g');
  const filters = defaultFilters();
  const ranges = { ...filters.ranges, protein_g: { on:true, low:0, high:1 } };
  expect(matchesFilters(missing,{...filters,ranges})).toBe(false);
  expect(matchesFilters(zero,{...filters,ranges})).toBe(true);
  const logged = trayToMealItems([defaultItem(missing)],labels)[0]!;
  expect(logged.clarifications).toEqual(expect.arrayContaining([
    expect.objectContaining({questionId:'food.missing',optionId:expect.stringContaining('protein_g')}),
  ]));
});
test('verified duplicates resolve to one record without hiding other regional variants', () => {
  const ids = new Set(rows.map(r => r.id));
  expect(ids.has('vdd:dish:VPF-000004')).toBe(false);
  expect(ids.has('vdd:dish:VPF-000009')).toBe(true);
  expect(ids.has('vdd:dish:HAP-211082')).toBe(false);
  expect(ids.has('vdd:dish:HAP-213056')).toBe(true);
});

test('filtering can find matches beyond the first 24 search hits', () => {
  const foods = Array.from({ length: 26 }, (_, i) => ({
    ...rows[0]!, kind: 'dish' as const, id: 'vdd:dish:' + i, name: 'Cơm ' + i, kcal: i,
  }));
  const hits = findCatalog(foods, 'com', labels, food => food.per.kcal === 25);
  expect(hits.dishes.map(f => f.key)).toEqual(['vdd:dish:25']);
});

describe('VDD dish serving weight', () => {
  test('Chả quế borrows its weight from the same food per 100 g', () => {
    const food = findCatalog(rows, 'cha que', labels).dishes.find(f => f.key === 'vdd:dish:VPF-000437')!;
    expect(food.serving?.grams).toBe(32);
    expect(food.vdd).toMatchObject({ region: 'VPF', estimated: true });
    expect(canUseGrams(food)).toBe(true);
    // 2 servings (as logged) ≈ 64 g = 216 kcal; 100 g = 338 kcal.
    expect(itemNutrients({ ...defaultItem(food), amount: 2 }).kcal).toBe(216);
    expect(itemNutrients({ food, mode: 'gram', amount: 100 }).kcal).toBe(338);
  });

  test('Bánh bèo Hải Phòng is not given the weight of plain bánh bèo, but offers it per 100 g', () => {
    const food = findCatalog(rows, 'banh beo', labels).dishes.find(f => f.key === 'vdd:dish:HAP-211054')!;
    expect(food.serving?.grams).toBeNull();
    expect(food.vdd).toMatchObject({ region: 'HAP', estimated: false });
    expect(food.vdd?.per100).toMatchObject({ key: 'vdd:ingredient:15002', per: expect.objectContaining({ kcal: 118 }) });
    expect(defaultItem(food.vdd!.per100!)).toMatchObject({ mode: 'gram', amount: 100 });
  });

  test('regions come from the dish code', () => {
    expect(regionOf('vdd:dish:HAN-113047')).toBe('HAN');
    expect(regionOf('vdd:dish:SFF-111032')).toBe('SFF');
    expect(regionOf('vdd:ingredient:10001')).toBeNull();
  });

  test('a share of VDD dishes gets an estimated weight, each within a plausible range', () => {
    const index = catalogIndex(rows);
    const grams = rows.filter(r => r.kind === 'dish').map(r => dishGrams(r, index)).filter((g): g is number => g != null);
    expect(grams.length).toBeGreaterThan(50);
    expect(grams.every(g => g >= 5 && g <= 2000)).toBe(true);
  });
});
