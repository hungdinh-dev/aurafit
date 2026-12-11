import { nutrition } from '@aurafit/core';

import { CATEGORY_EMOJI, DEFAULT_FOOD_EMOJI, emojiForName, foodVisual, mainItemOf } from '../foodVisual';

describe('food visuals', () => {
  it('picks the most specific dish emoji', () => {
    expect(emojiForName('Phở bò tái')).toBe('🍜');
    expect(emojiForName('Cà phê sữa đá')).toBe('☕');
    expect(emojiForName('Cá kho tộ')).toBe('🐟');
    expect(emojiForName('Cà chua')).toBe('🍅');
    expect(emojiForName('Trứng ốp la')).toBe('🥚');
    expect(emojiForName('Cơm tấm sườn bì chả')).toBe('🍚');
    expect(emojiForName('Bánh mì thịt')).toBe('🥖');
    expect(emojiForName('Trái bơ')).toBe('🥑');
    expect(emojiForName('Sinh tố bơ')).toBe('🧃');
    expect(emojiForName('Bia Sài Gòn')).toBe('🍺');
    expect(emojiForName('Trà sữa trân châu')).toBe('🧋');
    expect(emojiForName('xyz')).toBeNull();
  });

  it('falls back to the category, then a plate', () => {
    const food = nutrition.FOOD_DB[0]!;
    expect(foodVisual({ name: 'zzz', builtinId: food.id })).toEqual({
      emoji: CATEGORY_EMOJI[food.category],
      category: food.category,
    });
    expect(foodVisual({ name: 'zzz' })).toEqual({ emoji: DEFAULT_FOOD_EMOJI, category: null });
  });

  it('every built-in food gets an emoji', () => {
    for (const f of nutrition.FOOD_DB) expect(foodVisual({ name: f.name, builtinId: f.id }).emoji).toMatch(/\S/);
  });

  it('main item of a meal', () => {
    expect(
      mainItemOf([
        { name: 'a', kcal: 10 },
        { name: 'b', kcal: 300 },
      ])?.name,
    ).toBe('b');
    expect(mainItemOf([])).toBeNull();
  });
});
