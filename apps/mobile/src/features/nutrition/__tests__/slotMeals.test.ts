import type { Tables } from '@aurafit/db';

import { leftWithout, mealsInSlot, mergeMeals, photoTarget, slotItems, slotPhotos, slotTimeRange } from '../slotMeals';

type Meal = Tables<'meal_entries'> & { meal_items: Tables<'meal_items'>[] };

const dish = (id: string, kcal: number) => ({ id, name: id, kcal }) as Tables<'meal_items'>;
const entry = (id: string, slot: string, at: string, items: Tables<'meal_items'>[], extra: Partial<Meal> = {}) =>
  ({
    id,
    meal_slot: slot,
    eaten_at: `2026-12-23T${at}:00Z`,
    local_date: '2026-12-23',
    photo_path: null,
    extra_photo_paths: [],
    meal_items: items,
    ...extra,
  }) as unknown as Meal;

// Five dishes added at five different times, stored out of order, plus lunch.
const day = [
  entry('e3', 'breakfast', '01:15', [dish('coffee', 75)]),
  entry('e1', 'breakfast', '00:10', [dish('rice', 376)], { photo_path: 'u/a.jpg' }),
  entry('l1', 'lunch', '05:30', [dish('chicken', 322)]),
  entry('e2', 'breakfast', '00:25', [dish('egg', 57)]),
  entry('e5', 'breakfast', '02:40', [dish('banana', 92)]),
  entry('e4', 'breakfast', '01:50', [dish('yogurt', 61)]),
];
const breakfast = mealsInSlot(day, 'breakfast');

describe('slot of a day', () => {
  it('shows every dish of the slot in eating order, whenever it was added', () => {
    expect(slotItems(breakfast).map((r) => r.item.id)).toEqual(['rice', 'egg', 'coffee', 'yogurt', 'banana']);
    expect(slotItems(breakfast)[2]?.meal.id).toBe('e3');
  });

  it('counts unknown slots as snack and copes with no meals', () => {
    expect(mealsInSlot([entry('x', 'late', '15:00', [])], 'snack')).toHaveLength(1);
    expect(mealsInSlot(undefined, 'lunch')).toEqual([]);
  });

  it('gives the time range of entries that hold dishes', () => {
    expect(slotTimeRange(breakfast)).toEqual({ first: '2026-12-23T00:10:00Z', last: '2026-12-23T02:40:00Z' });
    expect(slotTimeRange([entry('p', 'lunch', '05:00', [])])).toBeNull();
  });

  it('merges the slot into one meal to save or repeat', () => {
    expect(mergeMeals(breakfast)).toMatchObject({ id: 'e5', meal_slot: 'breakfast' });
    expect(mergeMeals(breakfast)?.meal_items).toHaveLength(5);
    expect(mergeMeals([])).toBeNull();
  });

  it('says what stays after a delete', () => {
    expect(leftWithout(breakfast, 'coffee')).toEqual({ count: 4, kcal: 586 });
    expect(leftWithout(mealsInSlot(day, 'lunch'), 'chicken')).toEqual({ count: 0, kcal: 0 });
  });
});

describe('photos of a slot', () => {
  it('collects the photos of every entry and adds to the one that has some', () => {
    const entries = [breakfast[1]!, breakfast[0]!];
    expect(slotPhotos(entries)).toEqual([{ meal: breakfast[0], path: 'u/a.jpg', isCover: true }]);
    expect(photoTarget(entries)?.id).toBe('e1');
  });

  it('stops at three photos for the whole slot', () => {
    const more = entry('p2', 'breakfast', '03:00', [], { photo_path: 'u/b.jpg', extra_photo_paths: ['u/c.jpg'] });
    expect(photoTarget([breakfast[0]!, more])).toBeNull();
    expect(photoTarget([])).toBeNull();
    expect(photoTarget([breakfast[1]!])?.id).toBe('e2');
  });
});
