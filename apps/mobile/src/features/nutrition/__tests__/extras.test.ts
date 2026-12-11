import { nutrition } from '@aurafit/core';

import { AnalyzeResponseSchema, barcodeExtras, computeDraft, draftFromAnalysis } from '../analysis';
import { builtinTrayFood, recentTrayFood } from '../foodSources';
import { computeEditedExtras, editStateFromRow, itemPatch } from '../itemEdit';
import { defaultItem, itemWithServings, trayToMealItems, type PortionLabels } from '../tray';

const labels: PortionLabels = { lang: 'vi', decimal: ',', unitLabel: (u) => (u === 'serving' ? 'phần' : u) };
const food = (id: string) => nutrition.FOOD_DB.find((f) => f.id === id)!;

describe('extra nutrients through the logging flows', () => {
  it('AI items: extras parsed, missing ones unknown, scaled by portion', () => {
    const res = AnalyzeResponseSchema.parse({
      analysis: {
        is_food: true,
        items: [
          { name: 'Trứng', kcal: 140, protein_g: 12, carb_g: 1, fat_g: 10, sugar_g: 0, cholesterol_mg: 370, sat_fat_g: 3.1 },
          { name: 'Cơm', kcal: 200, protein_g: 4, carb_g: 44, fat_g: 0.4, sugar_g: 0, caffeine_mg: 'x' },
        ],
      },
    });
    const draft = draftFromAnalysis(res, { source: 'photo', slot: 'lunch' });
    expect(draft.items[0]!.extras).toEqual({ sat_fat_g: 3.1, cholesterol_mg: 370, caffeine_mg: null, alcohol_g: null });
    expect(draft.items[1]!.extras?.caffeine_mg).toBeNull();
    const { items } = computeDraft(draft, {}, 0.5);
    expect(items[0]!.finalExtras.cholesterol_mg).toBe(185);
    expect(items[1]!.finalExtras.cholesterol_mg).toBeNull();
  });

  it('built-in foods carry sourced extras into the saved items', () => {
    const egg = builtinTrayFood(food('trung-luoc'), 'vi');
    expect(egg.perExtras?.cholesterol_mg).toBeGreaterThan(150);
    const [item] = trayToMealItems([itemWithServings(egg, 2)], labels);
    expect(item!.finalExtras.cholesterol_mg).toBeCloseTo(2 * egg.perExtras!.cholesterol_mg!, 5);
  });

  it('recent items reuse the logged extras (unknown stays unknown)', () => {
    const row = {
      id: 'i1',
      meal_entry_id: 'm1',
      user_id: 'u1',
      name: 'Phở',
      portion_text: '1 tô',
      quantity: 1,
      kcal: 450,
      protein_g: 25,
      carb_g: 60,
      fat_g: 12,
      sugar_g: 2,
      fiber_g: 1,
      sodium_mg: 1500,
      sat_fat_g: null,
      cholesterol_mg: 90,
      caffeine_mg: null,
      alcohol_g: null,
      confidence: null,
      clarifications: null,
      saved_food_id: null,
      barcode: null,
    };
    const [item] = trayToMealItems([defaultItem(recentTrayFood(row))], labels);
    expect(item!.finalExtras).toEqual({ sat_fat_g: null, cholesterol_mg: 90, caffeine_mg: null, alcohol_g: null });
  });

  it('barcode extras per 100 g', () => {
    const p = {
      kcal_100g: 400,
      protein_g_100g: 5,
      carb_g_100g: 60,
      fat_g_100g: 15,
      sugar_g_100g: 30,
      fiber_g_100g: 1,
      sodium_mg_100g: 200,
      sat_fat_g_100g: 8,
      cholesterol_mg_100g: null,
    };
    expect(barcodeExtras(p, 50)).toEqual({ sat_fat_g: 4, cholesterol_mg: null, caffeine_mg: null, alcohol_g: null });
  });

  it('item editor: fried egg adds cholesterol, a portion change scales, and edits round-trip', () => {
    const row = {
      name: 'Cơm tấm',
      portion_text: '1 đĩa',
      quantity: 1,
      clarifications: null,
      kcal: 600,
      protein_g: 30,
      carb_g: 80,
      fat_g: 18,
      sugar_g: 3,
      fiber_g: 2,
      sodium_mg: 900,
      sat_fat_g: 6,
      cholesterol_mg: 100,
      caffeine_mg: 0,
      alcohol_g: 0,
    };
    const state = editStateFromRow(row);
    const withEgg = computeEditedExtras({ ...state, extras: ['friedEgg'] });
    expect(withEgg.cholesterol_mg).toBe(100 + 186);
    expect(computeEditedExtras({ ...state, factor: 2 }).sat_fat_g).toBe(12);
    const patch = itemPatch({ ...state, extras: ['friedEgg'] }, { unitLabel: () => 'đĩa' });
    const again = editStateFromRow({ ...row, ...patch });
    expect(again.baseExtras.cholesterol_mg).toBeCloseTo(100, 0);
    // Unknown stays unknown through edits.
    expect(
      computeEditedExtras({ ...editStateFromRow({ ...row, cholesterol_mg: null }), extras: ['friedEgg'] }).cholesterol_mg,
    ).toBeNull();
  });
});
