import { nutrition } from '@aurafit/core';

import { builtinTrayFood, quickTrayFood, recentTrayFood, savedTrayFood } from '../foodSources';
import { MARK_BUILTIN, builtinFoodIdOf } from '../itemEdit';
import type { PortionUnit } from '../portion';
import {
  addServing,
  canUseGrams,
  convertMode,
  countInTray,
  defaultItem,
  gramsPerServing,
  isValidAmount,
  isWeightOnly,
  itemNutrients,
  itemWithServings,
  portionTextOf,
  quantityOf,
  removeItem,
  servingRefText,
  trayToMealItems,
  trayTotals,
  upsertItem,
  useFoodTray,
  usedSavedFoods,
  type PortionLabels,
} from '../tray';

const VI_UNITS: Record<PortionUnit, string> = {
  serving: 'phần',
  largeBowl: 'tô',
  bowl: 'bát',
  plate: 'đĩa',
  cup: 'cốc',
  piece: 'miếng',
  gram: 'g',
};
const labels: PortionLabels = { lang: 'vi', decimal: ',', unitLabel: (u) => VI_UNITS[u] };
const en: PortionLabels = { lang: 'en', decimal: '.', unitLabel: (u, n) => (u === 'serving' ? (n > 1 ? 'servings' : 'serving') : u) };

const pho = builtinTrayFood(nutrition.builtinFoodById('pho-bo')!, 'vi');
const chicken = builtinTrayFood(nutrition.builtinFoodById('uc-ga')!, 'vi');
const rice = builtinTrayFood(nutrition.builtinFoodById('com-trang')!, 'vi');

const n = (kcal: number, protein_g = 0, carb_g = 0, fat_g = 0): nutrition.Nutrients => ({
  kcal,
  protein_g,
  carb_g,
  fat_g,
  fiber_g: 0,
  sugar_g: 0,
  sodium_mg: 0,
});

type SavedFood = Parameters<typeof savedTrayFood>[0];
const savedRow = (over: Partial<SavedFood>): SavedFood => ({
  id: 'f1',
  user_id: 'u1',
  name: 'Granola (40 g)',
  kind: 'item',
  kcal: 180,
  protein_g: 4,
  carb_g: 26,
  fat_g: 7,
  fiber_g: 3,
  sugar_g: 8,
  sodium_mg: 40,
  usual_slot: 'breakfast',
  use_count: 3,
  last_used_at: null,
  created_at: '2026-12-01T00:00:00Z',
  saved_food_items: [],
  ...over,
} as SavedFood);

type ItemRow = Parameters<typeof recentTrayFood>[0];
const itemRow = (over: Partial<ItemRow>): ItemRow => ({
  id: 'i1',
  meal_entry_id: 'm1',
  user_id: 'u1',
  name: 'Cơm gà xối mỡ',
  quantity: 1,
  portion_text: '1 đĩa (~380 g)',
  kcal: 700,
  protein_g: 32,
  carb_g: 80,
  fat_g: 26,
  fiber_g: 2,
  sugar_g: 3,
  sodium_mg: 1100,
  saved_food_id: null,
  barcode: null,
  confidence: null,
  clarifications: null,
  ...over,
} as ItemRow);

describe('tray items', () => {
  it('starts a database food at one serving, a 100 g food in grams', () => {
    expect(defaultItem(pho)).toMatchObject({ mode: 'serving', amount: 1 });
    expect(isWeightOnly(chicken)).toBe(true);
    expect(defaultItem(chicken)).toMatchObject({ mode: 'gram', amount: 100 });
    expect(canUseGrams(pho)).toBe(true);
    expect(gramsPerServing(pho)).toBe(550);
  });

  it('scales nutrients by servings or grams', () => {
    expect(itemNutrients({ food: pho, mode: 'serving', amount: 1.5 }).kcal).toBe(675);
    expect(itemNutrients({ food: pho, mode: 'gram', amount: 275 }).kcal).toBe(225);
    expect(itemNutrients({ food: chicken, mode: 'gram', amount: 150 }).protein_g).toBeCloseTo(46.5);
  });

  it('previews an empty or unparseable amount as zero instead of throwing', () => {
    // PortionEditor sets amount = NaN while the field is cleared to type a new number.
    expect(itemNutrients({ food: pho, mode: 'gram', amount: Number.NaN }).kcal).toBe(0);
    expect(itemNutrients({ food: pho, mode: 'serving', amount: Number.NaN }).kcal).toBe(0);
    expect(itemNutrients({ food: chicken, mode: 'gram', amount: Number.NaN }).protein_g).toBe(0);
  });

  it('switches serving ↔ gram without changing the amount of food', () => {
    const g = convertMode({ food: pho, mode: 'serving', amount: 1.5 }, 'gram');
    expect(g).toMatchObject({ mode: 'gram', amount: 825 });
    expect(convertMode(g, 'serving')).toMatchObject({ mode: 'serving', amount: 1.5 });
    expect(itemWithServings(chicken, 2)).toMatchObject({ mode: 'gram', amount: 200 });
  });

  it('writes the portion text', () => {
    expect(portionTextOf({ food: pho, mode: 'serving', amount: 1.5 }, labels)).toBe('1½ tô (≈ 825 g)');
    expect(portionTextOf({ food: pho, mode: 'gram', amount: 300 }, labels)).toBe('300 g');
    expect(portionTextOf({ food: chicken, mode: 'gram', amount: 150 }, labels)).toBe('150 g');
    expect(servingRefText(rice, labels)).toBe('1 bát (≈ 150 g)');
    expect(portionTextOf({ food: builtinTrayFood(nutrition.builtinFoodById('pho-bo')!, 'en'), mode: 'serving', amount: 2 }, en)).toBe(
      '2 bowls (≈ 1100 g)',
    );
  });

  it('validates amounts', () => {
    expect(isValidAmount('serving', 0.5)).toBe(true);
    expect(isValidAmount('serving', 0)).toBe(false);
    expect(isValidAmount('serving', Number.NaN)).toBe(false);
    expect(isValidAmount('gram', 5000)).toBe(false);
    expect(isValidAmount('gram', 80)).toBe(true);
  });

  it('adds servings, merging the same food', () => {
    let items = addServing([], pho);
    items = addServing(items, pho);
    items = addServing(items, chicken);
    expect(items).toHaveLength(2);
    expect(countInTray(items, pho.key)).toBe(2);
    items = addServing(items, chicken);
    expect(items[1]).toMatchObject({ mode: 'gram', amount: 200 });
    expect(countInTray(items, chicken.key)).toBe(2);
    expect(countInTray(items, rice.key)).toBe(0);
    expect(trayTotals(items).kcal).toBe(900 + 330);
    items = upsertItem(items, { food: pho, mode: 'serving', amount: 0.5 });
    expect(countInTray(items, pho.key)).toBe(0.5);
    expect(removeItem(items, pho.key)).toHaveLength(1);
  });
});

describe('recent and saved foods in the tray', () => {
  it('uses the logged portion as one serving of a recent item', () => {
    const food = recentTrayFood(itemRow({}));
    expect(food.serving).toBeNull();
    expect(gramsPerServing(food)).toBe(380);
    const item = { food, mode: 'serving' as const, amount: 1.5 };
    expect(portionTextOf(defaultItem(food), labels)).toBe('1 đĩa (~380 g)');
    expect(portionTextOf(item, labels)).toBe('1½ đĩa (≈ 570 g)');
    expect(quantityOf(item)).toBe(1.5);
    expect(itemNutrients(item).kcal).toBe(1050);
  });

  it('keeps the factor of a recent item logged at 2 portions', () => {
    const food = recentTrayFood(itemRow({ quantity: 2, portion_text: '2 bát (≈ 300 g)', kcal: 390 }));
    expect(quantityOf({ food, mode: 'serving', amount: 1 })).toBe(2);
    expect(quantityOf({ food, mode: 'serving', amount: 0.5 })).toBe(1);
    expect(portionTextOf({ food, mode: 'serving', amount: 0.5 }, labels)).toBe('1 bát (≈ 150 g)');
  });

  it('decodes the serving of a custom saved food', () => {
    const food = savedTrayFood(savedRow({}), labels);
    expect(food.name).toBe('Granola');
    expect(isWeightOnly(food)).toBe(true);
    expect(defaultItem(food)).toMatchObject({ mode: 'gram', amount: 40 });
    expect(itemNutrients({ food, mode: 'gram', amount: 60 }).kcal).toBe(270);
  });

  it('gives a saved food without a serving "1 phần"', () => {
    const food = savedTrayFood(savedRow({ name: 'Bún chả Hàng Mành' }), labels);
    expect(servingRefText(food, labels)).toBe('1 phần');
    expect(portionTextOf({ food, mode: 'serving', amount: 2 }, labels)).toBe('2 phần');
  });
});

describe('trayToMealItems', () => {
  it('builds one meal item per food with portion, quantity and marks', () => {
    const saved = savedTrayFood(savedRow({}), labels);
    const quick = quickTrayFood('Thêm nhanh', n(250, 10, 30, 10), labels);
    const items = [
      { food: pho, mode: 'serving' as const, amount: 1.5 },
      defaultItem(saved),
      defaultItem(quick),
    ];
    const meal = trayToMealItems(items, labels);
    expect(meal).toHaveLength(3);
    expect(meal[0]).toMatchObject({ name: 'Phở bò', portionText: '1½ tô (≈ 825 g)', quantity: 1.5, savedFoodId: null });
    expect(meal[0]!.final.kcal).toBe(675);
    expect(meal[0]!.clarifications[0]).toMatchObject({ questionId: MARK_BUILTIN, optionId: 'pho-bo' });
    expect(builtinFoodIdOf(meal[0]!.clarifications)).toBe('pho-bo');
    expect(meal[1]).toMatchObject({ name: 'Granola', portionText: '40 g', quantity: 1, savedFoodId: 'f1', clarifications: [] });
    expect(meal[2]).toMatchObject({ name: 'Thêm nhanh', portionText: '1 phần', quantity: 1 });
    expect(meal[2]!.final.kcal).toBe(250);
    expect(usedSavedFoods(items)).toEqual([{ id: 'f1', use_count: 3 }]);
  });

  it('expands a combo into its parts', () => {
    const combo = savedTrayFood(
      savedRow({
        id: 'c1',
        name: 'Bữa sáng quen',
        kind: 'combo',
        kcal: 500,
        saved_food_items: [
          { id: 'p1', saved_food_id: 'c1', name: 'Bánh mì ốp la', quantity: 1, ...n(400, 15, 45, 17) },
          { id: 'p2', saved_food_id: 'c1', name: 'Cà phê sữa đá', quantity: 1, ...n(100, 2, 18, 3) },
        ] as SavedFood['saved_food_items'],
      }),
      labels,
    );
    const meal = trayToMealItems([{ food: combo, mode: 'serving', amount: 2 }], labels);
    expect(meal.map((i) => i.name)).toEqual(['Bánh mì ốp la', 'Cà phê sữa đá']);
    expect(meal.map((i) => i.final.kcal)).toEqual([800, 200]);
    expect(meal.every((i) => i.quantity === 2 && i.savedFoodId === 'c1' && i.portionText === null)).toBe(true);
  });
});

describe('useFoodTray', () => {
  afterEach(() => useFoodTray.getState().clear());

  it('collects foods for a day and clears', () => {
    const s = useFoodTray.getState();
    s.addServing(pho, '2026-12-10');
    s.addServing(pho, '2026-12-10');
    s.setSlot('lunch');
    expect(useFoodTray.getState()).toMatchObject({ day: '2026-12-10', slot: 'lunch' });
    expect(countInTray(useFoodTray.getState().items, pho.key)).toBe(2);
    s.put({ food: pho, mode: 'gram', amount: 300 }, '2026-12-10');
    expect(useFoodTray.getState().items).toHaveLength(1);
    s.remove(pho.key);
    expect(useFoodTray.getState().items).toHaveLength(0);
    s.clear();
    expect(useFoodTray.getState()).toMatchObject({ items: [], slot: null, day: null });
  });
});
