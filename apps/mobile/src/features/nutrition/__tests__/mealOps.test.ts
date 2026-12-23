import type { Tables } from '@aurafit/db';

import {
  addPartsToMeal,
  defaultFoodName,
  deleteMealItem,
  findSavedByName,
  lastMealInSlot,
  mealRestoreRows,
  moveMealItem,
  moveTargetOf,
  movedMealEatenAt,
  partsFromSavedFood,
  rankSavedFoods,
  recentItems,
  restoreMeal,
  restoreMeals,
  savedFoodFromMeal,
  undoAdd,
  undoDeleteItem,
  undoMove,
  type Client,
} from '../mealOps';
import { UNDO_MS, useUndoToast } from '../undo';

type Meal = Tables<'meal_entries'> & { meal_items: Tables<'meal_items'>[] };
type Saved = Tables<'saved_foods'> & { saved_food_items: Tables<'saved_food_items'>[] };

const N = {
  kcal: 0,
  protein_g: 0,
  carb_g: 0,
  fat_g: 0,
  sugar_g: 0,
  fiber_g: 0,
  sodium_mg: 0,
  sat_fat_g: null,
  cholesterol_mg: null,
  caffeine_mg: null,
  alcohol_g: null,
};

function item(id: string, name: string, kcal: number, extra: Partial<Tables<'meal_items'>> = {}): Tables<'meal_items'> {
  return {
    ...N,
    id,
    meal_entry_id: 'm1',
    user_id: 'u1',
    name,
    portion_text: null,
    quantity: 1,
    kcal,
    protein_g: kcal / 20,
    confidence: null,
    clarifications: null,
    saved_food_id: null,
    barcode: null,
    ...extra,
  };
}

function meal(id: string, items: Tables<'meal_items'>[], extra: Partial<Meal> = {}): Meal {
  return {
    id,
    user_id: 'u1',
    eaten_at: '2026-12-10T05:20:00Z',
    local_date: '2026-12-10',
    extra_photo_paths: [],
    meal_slot: 'lunch',
    source: 'photo',
    photo_path: 'u1/a.jpg',
    ai_request_id: 'r1',
    is_shared: false,
    created_at: '2026-12-10T05:21:00Z',
    updated_at: '2026-12-10T05:22:00Z',
    meal_items: items.map((i) => ({ ...i, meal_entry_id: id })),
    ...extra,
  };
}

function saved(id: string, name: string, use: number, slot: string | null, extra: Partial<Saved> = {}): Saved {
  return {
    ...N,
    id,
    user_id: 'u1',
    name,
    kind: 'item',
    kcal: 100,
    usual_slot: slot,
    use_count: use,
    last_used_at: null,
    created_at: '2026-12-01T00:00:00Z',
    saved_food_items: [],
    ...extra,
  };
}

/** Minimal chainable fake of the Supabase query builder; records every terminal call. */
function fakeClient(options: { failItems?: boolean } = {}) {
  const calls: { table: string; op: string; payload?: unknown; filter?: unknown }[] = [];
  let counter = 0;
  const client = {
    from(table: string) {
      const state: { op: string; payload?: unknown; filter?: unknown } = { op: 'select' };
      const result = () => {
        calls.push({ table, ...state });
        if (options.failItems && table === 'meal_items' && state.op === 'insert') {
          return { data: null, error: new Error('items failed') };
        }
        if (state.op === 'insert') {
          const rows = Array.isArray(state.payload) ? state.payload : [state.payload];
          const data = rows.map(() => ({ id: `${table}-${++counter}` }));
          return { data: Array.isArray(state.payload) ? data : data[0], error: null };
        }
        return { data: state.op === 'select' ? [] : null, error: null };
      };
      const builder = {
        insert(payload: unknown) {
          state.op = 'insert';
          state.payload = payload;
          return builder;
        },
        update(payload: unknown) {
          state.op = 'update';
          state.payload = payload;
          return builder;
        },
        delete() {
          state.op = 'delete';
          return builder;
        },
        select() {
          return builder;
        },
        eq(col: string, value: unknown) {
          state.filter = { [col]: value };
          return builder;
        },
        limit() {
          return builder;
        },
        in(col: string, values: unknown) {
          state.filter = { [col]: values };
          return builder;
        },
        single() {
          return Promise.resolve(result());
        },
        then(resolve: (v: unknown) => void, reject: (e: unknown) => void) {
          return Promise.resolve(result()).then(resolve, reject);
        },
      };
      return builder;
    },
  };
  return { client: client as unknown as Client, calls };
}

describe('undo a deleted meal', () => {
  const m = meal('m1', [item('i1', 'Cơm gà xối mỡ', 560), item('i2', 'Canh cải', 35)]);

  it('re-creates the entry and items with their own ids', () => {
    const rows = mealRestoreRows(m);
    expect(rows.entry).toMatchObject({ id: 'm1', eaten_at: m.eaten_at, photo_path: 'u1/a.jpg', meal_slot: 'lunch' });
    expect(rows.entry).not.toHaveProperty('meal_items');
    expect(rows.entry).not.toHaveProperty('updated_at');
    expect(rows.items.map((i) => i.id)).toEqual(['i1', 'i2']);
    expect(rows.items.every((i) => i.meal_entry_id === 'm1' && i.user_id === 'u1')).toBe(true);
  });

  it('inserts entry then items', async () => {
    const { client, calls } = fakeClient();
    await restoreMeal(client, m);
    expect(calls.map((c) => `${c.op} ${c.table}`)).toEqual(['insert meal_entries', 'insert meal_items']);
  });

  it('removes the half-restored entry when the items fail', async () => {
    const { client, calls } = fakeClient({ failItems: true });
    await expect(restoreMeal(client, m)).rejects.toThrow('items failed');
    expect(calls.at(-1)).toMatchObject({ op: 'delete', table: 'meal_entries', filter: { id: 'm1' } });
  });
});

describe('delete a dish of a slot', () => {
  const two = meal('m1', [item('i1', 'Xôi ngô', 376), item('i2', 'Trứng', 57)], { photo_path: null });
  const single = meal('m2', [item('i3', 'Chuối', 92)], { photo_path: null });

  it('keeps an entry that still has dishes; undo puts the dish back', async () => {
    const { client, calls } = fakeClient();
    const res = await deleteMealItem(client, two, 'i1');
    expect(res.mealDeleted).toBe(false);
    expect(calls).toEqual([{ table: 'meal_items', op: 'delete', payload: undefined, filter: { id: 'i1' } }]);
    await undoDeleteItem(client, res);
    expect(calls.at(-1)).toMatchObject({ table: 'meal_items', op: 'insert', payload: { id: 'i1', meal_entry_id: 'm1' } });
  });

  it('removes the entry with its last dish; undo brings both back', async () => {
    const { client, calls } = fakeClient();
    const res = await deleteMealItem(client, single, 'i3');
    expect(res.mealDeleted).toBe(true);
    expect(calls.at(-1)).toMatchObject({ table: 'meal_entries', op: 'delete', filter: { id: 'm2' } });
    calls.length = 0;
    await undoDeleteItem(client, res);
    expect(calls.map((c) => `${c.op} ${c.table}`)).toEqual(['insert meal_entries', 'insert meal_items']);
    expect(calls[0]!.payload).toMatchObject({ id: 'm2' });
  });

  it('keeps an entry that has a photo', async () => {
    const { client, calls } = fakeClient();
    const res = await deleteMealItem(client, meal('m3', [item('i4', 'Phở bò', 450)]), 'i4');
    expect(res.mealDeleted).toBe(false);
    expect(calls.some((c) => c.table === 'meal_entries')).toBe(false);
  });

  it('restores a whole slot in one go, or nothing', async () => {
    const ok = fakeClient();
    await restoreMeals(ok.client, [two, single]);
    expect(ok.calls.map((c) => (c.payload as unknown[]).length)).toEqual([2, 3]);
    const bad = fakeClient({ failItems: true });
    await expect(restoreMeals(bad.client, [two, single])).rejects.toThrow('items failed');
    expect(bad.calls.at(-1)).toMatchObject({ op: 'delete', table: 'meal_entries', filter: { id: ['m1', 'm2'] } });
  });
});

describe('save meal as My food', () => {
  it('makes a combo with the totals for several items', () => {
    const m = meal('m1', [item('i1', 'Cơm gà xối mỡ', 560), item('i2', 'Canh cải', 35, { quantity: 1.5 })]);
    const p = savedFoodFromMeal(m, '');
    expect(p.food).toMatchObject({
      name: 'Cơm gà xối mỡ + Canh cải',
      kind: 'combo',
      kcal: 595,
      usual_slot: 'lunch',
      use_count: 1,
    });
    expect(p.items).toHaveLength(2);
    expect(p.items[1]).toMatchObject({ name: 'Canh cải', quantity: 1.5, kcal: 35 });
  });

  it('saves a single item without parts', () => {
    const p = savedFoodFromMeal(meal('m1', [item('i1', 'Phở bò', 480)]), 'Phở sáng');
    expect(p.food).toMatchObject({ name: 'Phở sáng', kind: 'item', kcal: 480 });
    expect(p.items).toEqual([]);
  });

  it('shortens long default names and finds duplicates without accents', () => {
    const long = meal(
      'm1',
      Array.from({ length: 12 }, (_, i) => item(`i${i}`, `Món ăn số ${i} rất dài`, 10)),
    );
    expect(defaultFoodName(long).length).toBeLessThanOrEqual(120);
    expect(findSavedByName([saved('f', 'Cơm gà xối mỡ', 1, null)], 'com ga xoi mo')?.id).toBe('f');
  });
});

describe('add to meal + undo', () => {
  it('creates the meal on first add and counts the use', async () => {
    const { client, calls } = fakeClient();
    const food = saved('f1', 'Cà phê sữa đá', 4, 'breakfast', { last_used_at: '2026-12-09T00:00:00Z' });
    const res = await addPartsToMeal(client, {
      userId: 'u1',
      mealId: null,
      slot: 'breakfast',
      localDate: '2026-12-10',
      source: 'library',
      parts: partsFromSavedFood(food, 1),
      food,
      now: new Date('2026-12-10T00:30:00Z'),
    });
    expect(res.createdMeal).toBe(true);
    expect(res.itemIds).toHaveLength(1);
    expect(calls.find((c) => c.op === 'update')?.payload).toEqual({
      use_count: 5,
      last_used_at: '2026-12-10T00:30:00.000Z',
    });

    await undoAdd(client, res);
    const after = calls.slice(-2);
    expect(after[0]).toMatchObject({ op: 'delete', table: 'meal_entries', filter: { id: res.mealId } });
    expect(after[1]).toMatchObject({ op: 'update', payload: { use_count: 4, last_used_at: '2026-12-09T00:00:00Z' } });
  });

  it('adds into an existing meal and undo removes only the new items', async () => {
    const { client, calls } = fakeClient();
    const res = await addPartsToMeal(client, {
      userId: 'u1',
      mealId: 'm7',
      slot: 'lunch',
      localDate: '2026-12-10',
      source: 'recent',
      parts: [
        { ...N, name: 'Canh cải', portion_text: '1 chén', quantity: 1, kcal: 35, saved_food_id: null, barcode: null },
      ],
    });
    expect(res.createdMeal).toBe(false);
    expect(calls.some((c) => c.table === 'meal_entries')).toBe(false);
    await undoAdd(client, res);
    expect(calls.at(-1)).toMatchObject({ op: 'delete', table: 'meal_items', filter: { id: res.itemIds } });
  });

  it('creates a backfilled meal on the past day at its eaten_at; the use is counted now', async () => {
    const { client, calls } = fakeClient();
    const food = saved('f1', 'Cơm tấm', 2, 'lunch', { last_used_at: null });
    const res = await addPartsToMeal(client, {
      userId: 'u1',
      mealId: null,
      slot: 'lunch',
      localDate: '2026-12-10',
      source: 'library',
      parts: partsFromSavedFood(food, 1),
      food,
      now: new Date('2026-12-12T13:15:00Z'),
      eatenAt: '2026-12-10T05:00:00.000Z',
    });
    expect(calls.find((c) => c.table === 'meal_entries' && c.op === 'insert')?.payload).toMatchObject({
      local_date: '2026-12-10',
      eaten_at: '2026-12-10T05:00:00.000Z',
      meal_slot: 'lunch',
    });
    expect(calls.find((c) => c.table === 'saved_foods' && c.op === 'update')?.payload).toEqual({
      use_count: 3,
      last_used_at: '2026-12-12T13:15:00.000Z',
    });
    await undoAdd(client, res);
    expect(calls.at(-2)).toMatchObject({ op: 'delete', table: 'meal_entries', filter: { id: res.mealId } });
  });

  it('expands a combo at a portion', () => {
    const combo = saved('c1', 'Bữa sáng quen thuộc', 2, 'breakfast', {
      kind: 'combo',
      saved_food_items: [
        { ...N, id: 'p1', saved_food_id: 'c1', name: 'Cà phê', quantity: 1, kcal: 130 },
        { ...N, id: 'p2', saved_food_id: 'c1', name: 'Bánh mì', quantity: 1, kcal: 380 },
      ],
    });
    const parts = partsFromSavedFood(combo, 0.5);
    expect(parts.map((p) => [p.name, p.kcal, p.quantity, p.saved_food_id])).toEqual([
      ['Cà phê', 65, 0.5, 'c1'],
      ['Bánh mì', 190, 0.5, 'c1'],
    ]);
  });
});

describe('lists', () => {
  it('ranks by use, favouring the current slot', () => {
    const foods = [
      saved('cafe', 'Cà phê sữa đá', 24, 'breakfast'),
      saved('com', 'Cơm trắng', 30, 'dinner'),
      saved('canh', 'Canh cải', 11, null),
      saved('uc', 'Ức gà', 18, null),
    ];
    expect(rankSavedFoods(foods, 'dinner').map((f) => f.id)).toEqual(['com', 'uc', 'canh', 'cafe']);
    expect(rankSavedFoods(foods, 'breakfast')[0]?.id).toBe('cafe');
  });

  it('keeps the latest item per name and counts repeats', () => {
    const meals = [
      meal('old', [item('a', 'Canh cải', 35)], { eaten_at: '2026-12-08T05:00:00Z', local_date: '2026-12-08' }),
      meal('new', [item('b', 'Canh  cải'.replace('  ', ' '), 40), item('c', 'Cơm gà', 560)], {
        eaten_at: '2026-12-10T05:00:00Z',
      }),
    ];
    const r = recentItems(meals);
    expect(r.map((x) => [x.item.id, x.times])).toEqual([
      ['b', 2],
      ['c', 1],
    ]);
    expect(lastMealInSlot(meals, 'lunch', '2026-12-10')?.id).toBe('old');
    expect(lastMealInSlot(meals, 'dinner', '2026-12-10')).toBeNull();
  });
});

describe('undo toast store', () => {
  it('shows one toast and dismisses only its own id', () => {
    const id = useUndoToast.getState().show({ message: 'Đã xoá bữa trưa' });
    const toast = useUndoToast.getState().toast;
    expect(toast?.message).toBe('Đã xoá bữa trưa');
    expect((toast?.expiresAt ?? 0) - Date.now()).toBeLessThanOrEqual(UNDO_MS);
    useUndoToast.getState().dismiss(id + 1);
    expect(useUndoToast.getState().toast).not.toBeNull();
    useUndoToast.getState().dismiss(id);
    expect(useUndoToast.getState().toast).toBeNull();
  });
});

describe('move an item to another meal', () => {
  const lunch = meal('m1', [item('i1', 'Ức gà luộc', 322), item('i2', 'Cơm trắng', 200)], { photo_path: null });
  const dinner = meal('m2', [item('i3', 'Canh cải', 35)], { meal_slot: 'dinner', eaten_at: '2026-12-10T12:00:00Z', photo_path: null });

  it('targets the first meal of the slot that day, or none', () => {
    expect(moveTargetOf([lunch, dinner], 'i1', 'dinner')).toMatchObject({ from: { id: 'm1' }, item: { id: 'i1' }, toMealId: 'm2' });
    expect(moveTargetOf([lunch, dinner], 'i1', 'breakfast')?.toMealId).toBeNull();
    expect(moveTargetOf([lunch, dinner], 'i1', 'lunch')).toBeNull();
    expect(moveTargetOf([lunch, dinner], 'nope', 'dinner')).toBeNull();
  });

  it('never dates a created meal in the future', () => {
    const now = new Date('2026-12-10T08:00:00Z');
    expect(movedMealEatenAt('2026-12-10T12:00:00Z', now)).toBe(now.toISOString());
    expect(movedMealEatenAt('2026-12-10T00:00:00Z', now)).toBe('2026-12-10T00:00:00Z');
  });

  it('re-points the item and keeps a meal that still has dishes', async () => {
    const { client, calls } = fakeClient();
    const res = await moveMealItem(client, { itemId: 'i1', from: lunch, toSlot: 'dinner', toMealId: 'm2', eatenAt: 'x' });
    expect(res).toMatchObject({ toMealId: 'm2', toCreated: false, fromDeleted: false });
    expect(calls).toEqual([{ table: 'meal_items', op: 'update', payload: { meal_entry_id: 'm2' }, filter: { id: 'i1' } }]);
  });

  it('creates the target meal and removes the emptied one; undo restores both ways', async () => {
    const single = meal('m3', [item('i9', 'Lê', 52)], { meal_slot: 'snack', photo_path: null });
    const { client, calls } = fakeClient();
    const res = await moveMealItem(client, { itemId: 'i9', from: single, toSlot: 'breakfast', toMealId: null, eatenAt: '2026-12-10T00:00:00Z' });
    expect(res).toMatchObject({ toCreated: true, fromDeleted: true });
    expect(calls[0]).toMatchObject({ table: 'meal_entries', op: 'insert', payload: { meal_slot: 'breakfast', local_date: '2026-12-10', source: 'photo' } });
    expect(calls.at(-1)).toMatchObject({ table: 'meal_entries', op: 'delete', filter: { id: 'm3' } });

    calls.length = 0;
    await undoMove(client, res);
    expect(calls[0]).toMatchObject({ table: 'meal_entries', op: 'insert', payload: { id: 'm3', meal_slot: 'snack' } });
    expect(calls[0]!.payload).not.toHaveProperty('meal_items');
    expect(calls[1]).toMatchObject({ table: 'meal_items', op: 'update', payload: { meal_entry_id: 'm3' }, filter: { id: 'i9' } });
    expect(calls.at(-1)).toMatchObject({ table: 'meal_entries', op: 'delete', filter: { id: res.toMealId } });
  });

  it('keeps an emptied meal that has a photo', async () => {
    const withPhoto = meal('m4', [item('i5', 'Phở bò', 450)], { meal_slot: 'breakfast' });
    const { client } = fakeClient();
    const res = await moveMealItem(client, { itemId: 'i5', from: withPhoto, toSlot: 'lunch', toMealId: 'm1', eatenAt: 'x' });
    expect(res.fromDeleted).toBe(false);
  });
});
