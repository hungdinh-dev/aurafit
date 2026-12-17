import { groupDayMeals, slotAtY, type MealLike } from '../meals';

const item = (id: string, name: string, kcal: number | null, protein: number | null = 0) => ({
  id,
  name,
  portion_text: null,
  kcal,
  protein_g: protein,
});

describe('groupDayMeals', () => {
  it('returns four empty slots for no meals', () => {
    const day = groupDayMeals(undefined);
    expect(day.slots.map((s) => s.slot)).toEqual(['breakfast', 'lunch', 'dinner', 'snack']);
    expect(day.loggedSlots).toBe(0);
    expect(day.kcal).toBe(0);
    expect(day.slots.every((s) => s.share === 0 && s.firstAt === null)).toBe(true);
  });

  it('groups entries by slot in eating order and sums kcal, protein and shares', () => {
    const meals: MealLike[] = [
      { id: 'm2', meal_slot: 'lunch', eaten_at: '2026-12-13T05:30:00Z', meal_items: [item('a', 'Cơm tấm', 600.4, 30.6)] },
      { id: 'm1', meal_slot: 'breakfast', eaten_at: '2026-12-13T00:30:00Z', meal_items: [item('b', 'Phở bò', 450, 25)] },
      { id: 'm3', meal_slot: 'lunch', eaten_at: '2026-12-13T05:00:00Z', meal_items: [item('c', 'Trà đá', 0), item('d', 'Chuối', 150, 1)] },
    ];
    const day = groupDayMeals(meals);
    const lunch = day.slots[1]!;
    expect(lunch.items.map((i) => i.name)).toEqual(['Trà đá', 'Chuối', 'Cơm tấm']);
    expect(lunch.items[2]!.mealId).toBe('m2');
    expect(lunch.kcal).toBe(750);
    expect(lunch.proteinG).toBe(32);
    expect(lunch.firstAt).toBe('2026-12-13T05:00:00Z');
    expect(day.kcal).toBe(1200);
    expect(day.loggedSlots).toBe(2);
    expect(day.slots[0]!.share).toBeCloseTo(0.375);
    expect(day.slots[2]!.items).toHaveLength(0);
  });

  it('treats unknown slots as snack and missing numbers as 0', () => {
    const day = groupDayMeals([{ id: 'x', meal_slot: 'late', eaten_at: '2026-12-13T15:00:00Z', meal_items: [item('e', 'Bánh', null, null)] }]);
    expect(day.slots[3]!.items).toHaveLength(1);
    expect(day.slots[3]!.kcal).toBe(0);
    expect(day.loggedSlots).toBe(1);
  });

  it('ignores entries without items when picking the slot time', () => {
    const day = groupDayMeals([
      { id: 'e', meal_slot: 'dinner', eaten_at: '2026-12-13T10:00:00Z', meal_items: [] },
      { id: 'f', meal_slot: 'dinner', eaten_at: '2026-12-13T12:00:00Z', meal_items: [item('g', 'Gà', 300, 30)] },
    ]);
    expect(day.slots[2]!.firstAt).toBe('2026-12-13T12:00:00Z');
  });
});

describe('slotAtY', () => {
  const boxes = [
    { slot: 'breakfast' as const, y: 0, h: 100 },
    { slot: 'lunch' as const, y: 108, h: 100 },
    { slot: 'dinner' as const, y: 216, h: 80 },
    { slot: 'snack' as const, y: 304, h: 80 },
  ];
  it('finds the box under the finger', () => {
    expect(slotAtY(boxes, 50)).toBe('breakfast');
    expect(slotAtY(boxes, 250)).toBe('dinner');
  });
  it('snaps gaps and the outside to the nearest box', () => {
    expect(slotAtY(boxes, 105)).toBe('lunch');
    expect(slotAtY(boxes, -40)).toBe('breakfast');
    expect(slotAtY(boxes, 900)).toBe('snack');
  });
  it('ignores boxes not laid out yet', () => {
    expect(slotAtY([{ slot: 'lunch', y: 0, h: 0 }], 10)).toBeNull();
  });
});
