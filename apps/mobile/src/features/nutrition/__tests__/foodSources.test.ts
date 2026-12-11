import { nutrition } from '@aurafit/core';

import {
  categoryFoods,
  customTrayFood,
  frequentFoods,
  mineFoods,
  recentFoods,
  savedFoodName,
  searchAllFoods,
} from '../foodSources';
import { builtinMark } from '../itemEdit';
import { recentItems } from '../mealOps';
import type { PortionLabels } from '../tray';

const labels: PortionLabels = { lang: 'vi', decimal: ',', unitLabel: (u) => (u === 'serving' ? 'phần' : u) };

type SavedFood = Parameters<typeof mineFoods>[0][number];
type Meal = Parameters<typeof recentFoods>[0][number];
type Item = Meal['meal_items'][number];

const NUT = {
  kcal: 300,
  protein_g: 20,
  carb_g: 30,
  fat_g: 10,
  fiber_g: 0,
  sugar_g: 0,
  sodium_mg: 0,
  sat_fat_g: null,
  cholesterol_mg: null,
  caffeine_mg: null,
  alcohol_g: null,
};

const saved = (id: string, name: string, use_count = 0, usual_slot: string | null = null): SavedFood =>
  ({
    id,
    user_id: 'u1',
    name,
    kind: 'item',
    ...NUT,
    usual_slot,
    use_count,
    last_used_at: null,
    created_at: '2026-12-01T00:00:00Z',
    saved_food_items: [],
  }) as SavedFood;

let itemSeq = 0;
const item = (name: string, over: Partial<Item> = {}): Item =>
  ({
    id: `i${(itemSeq += 1)}`,
    meal_entry_id: 'm',
    user_id: 'u1',
    name,
    quantity: 1,
    portion_text: '1 tô',
    ...NUT,
    saved_food_id: null,
    barcode: null,
    confidence: null,
    clarifications: null,
    ...over,
  }) as Item;

const meal = (id: string, eatenAt: string, items: Item[], slot = 'lunch'): Meal =>
  ({
    id,
    user_id: 'u1',
    meal_slot: slot,
    source: 'library',
    local_date: eatenAt.slice(0, 10),
    eaten_at: eatenAt,
    photo_path: null,
    ai_request_id: null,
    meal_items: items,
  }) as unknown as Meal;

const foods = [saved('a', 'Phở gà nhà nấu', 5, 'breakfast'), saved('b', 'Granola (40 g)', 2), saved('c', 'Sữa chua Hy Lạp', 0)];
const meals = [
  meal('m1', '2026-12-09T12:00:00Z', [item('Phở gà nhà nấu', { saved_food_id: 'a' }), item('Trà đá')]),
  meal('m2', '2026-12-08T12:00:00Z', [item('Bún chả'), item('Trà đá')]),
  meal('m3', '2026-12-07T07:00:00Z', [item('Bún chả', { clarifications: [builtinMark('bun-cha')] as unknown as Item['clarifications'] })], 'breakfast'),
];

describe('searchAllFoods', () => {
  it('groups recent items, My foods and the database, without repeating a saved food', () => {
    const res = searchAllFoods('pho ga', { saved: foods, recents: recentItems(meals), labels });
    expect(res.mine.map((f) => f.name)).toEqual(['Phở gà nhà nấu']);
    expect(res.recent).toEqual([]);
    expect(res.builtin[0]?.name).toBe('Phở gà');
    expect(res.builtin.every((f) => f.source === 'builtin' && f.key.startsWith('db:'))).toBe(true);
  });

  it('finds recent items and keeps their built-in id', () => {
    const res = searchAllFoods('bun cha', { saved: foods, recents: recentItems(meals), labels });
    expect(res.recent.map((f) => f.name)).toEqual(['Bún chả']);
    expect(res.recent[0]).toMatchObject({ source: 'recent', builtinId: null });
    const tra = searchAllFoods('tra da', { saved: foods, recents: recentItems(meals), labels });
    expect(tra.recent[0]?.logged).toEqual({ portionText: '1 tô', quantity: 1 });
  });

  it('searches My foods by the name without the serving suffix', () => {
    const res = searchAllFoods('gra', { saved: foods, recents: [], labels });
    expect(res.mine.map((f) => f.name)).toEqual(['Granola']);
    expect(res.mine[0]?.serving).toMatchObject({ qty: 40, unit: 'g', grams: 40 });
  });

  it('returns nothing for an empty query', () => {
    expect(searchAllFoods('  ', { saved: foods, recents: recentItems(meals), labels })).toEqual({ recent: [], mine: [], builtin: [] });
  });
});

describe('lists without a query', () => {
  it('lists distinct recent items, newest first', () => {
    expect(recentFoods(meals, foods).map((f) => f.name)).toEqual(['Phở gà nhà nấu', 'Trà đá', 'Bún chả']);
    expect(recentFoods(meals, foods)[0]?.savedFood).toEqual({ id: 'a', use_count: 5 });
  });

  it('lists frequent foods: used saved foods first by count, then repeated items', () => {
    const list = frequentFoods(meals, foods, 'lunch', labels);
    expect(list.map((f) => f.name)).toEqual(['Phở gà nhà nấu', 'Bún chả', 'Granola', 'Trà đá']);
    expect(list[0]?.source).toBe('mine');
  });

  it('ranks My foods for the meal', () => {
    expect(mineFoods(foods, 'breakfast', labels).map((f) => f.name)).toEqual(['Phở gà nhà nấu', 'Granola', 'Sữa chua Hy Lạp']);
  });

  it('lists a database category', () => {
    const drinks = categoryFoods('drink', 'en');
    expect(drinks.length).toBeGreaterThanOrEqual(10);
    expect(drinks.every((f) => f.builtinId && nutrition.builtinFoodById(f.builtinId)?.category === 'drink')).toBe(true);
  });
});

describe('custom foods', () => {
  it('uses the saved row id as key when saved to My foods', () => {
    const row = saved('n1', 'Bánh cuốn (1 đĩa · 200 g)');
    expect(savedFoodName(row)).toBe('Bánh cuốn');
    const food = customTrayFood({
      name: 'Bánh cuốn',
      serving: { qty: 1, unit: 'đĩa', grams: 200 },
      nutrients: NUT,
      saved: row,
      labels,
    });
    expect(food).toMatchObject({ key: 'mine:n1', source: 'mine', savedFood: { id: 'n1', use_count: 0 } });
    const once = customTrayFood({ name: 'Chè', serving: null, nutrients: NUT, labels });
    expect(once.source).toBe('custom');
    expect(once.serving).toMatchObject({ qty: 1, unit: 'phần', grams: null });
    expect(customTrayFood({ name: 'Chè', serving: null, nutrients: NUT, labels }).key).not.toBe(once.key);
  });
});
