import {
  decodeSavedFoodName,
  encodeSavedFoodName,
  macroKcalMismatch,
  parseServingLabel,
  resolveManualNutrients,
  servingFromLabel,
} from './manualFood';

describe('resolveManualNutrients (quick add)', () => {
  it('keeps the entered kcal', () => {
    expect(resolveManualNutrients({ kcal: 350 })).toEqual({
      kcal: 350,
      protein_g: 0,
      carb_g: 0,
      fat_g: 0,
      sugar_g: 0,
      fiber_g: 0,
      sodium_mg: 0,
    });
  });

  it('computes kcal from the macros (4/4/9) when kcal is empty', () => {
    const n = resolveManualNutrients({ kcal: null, protein_g: 30, carb_g: 40, fat_g: 10 });
    expect(n?.kcal).toBe(370);
    expect(n?.protein_g).toBe(30);
  });

  it('rounds to storage precision and ignores negative / NaN values', () => {
    const n = resolveManualNutrients({ kcal: 120.6, protein_g: 10.04, fat_g: -3, carb_g: Number.NaN, sodium_mg: 99.6 });
    expect(n).toMatchObject({ kcal: 121, protein_g: 10, fat_g: 0, carb_g: 0, sodium_mg: 100 });
  });

  it('returns null when nothing was entered', () => {
    expect(resolveManualNutrients({})).toBeNull();
    expect(resolveManualNutrients({ kcal: 0 })).toBeNull();
  });
});

describe('macroKcalMismatch', () => {
  it('flags kcal far from the macros', () => {
    expect(macroKcalMismatch({ kcal: 100, protein_g: 30, carb_g: 40, fat_g: 10 })).toBe(370);
  });
  it('accepts close values and missing macros', () => {
    expect(macroKcalMismatch({ kcal: 360, protein_g: 30, carb_g: 40, fat_g: 10 })).toBeNull();
    expect(macroKcalMismatch({ kcal: 360 })).toBeNull();
  });
});

describe('serving labels', () => {
  it('parses an amount and a unit', () => {
    expect(parseServingLabel('1 đĩa')).toEqual({ qty: 1, unit: 'đĩa' });
    expect(parseServingLabel('1,5 chén')).toEqual({ qty: 1.5, unit: 'chén' });
    expect(parseServingLabel('½ ổ')).toEqual({ qty: 0.5, unit: 'ổ' });
    expect(parseServingLabel('1½ bát')).toEqual({ qty: 1.5, unit: 'bát' });
    expect(parseServingLabel('200g')).toEqual({ qty: 200, unit: 'g' });
    expect(parseServingLabel('đĩa')).toEqual({ qty: 1, unit: 'đĩa' });
    expect(parseServingLabel('đĩa', { requireNumber: true })).toBeNull();
    expect(parseServingLabel('  ')).toBeNull();
    expect(parseServingLabel('0 g')).toBeNull();
  });

  it('builds a serving from a label and weight', () => {
    expect(servingFromLabel('1 đĩa', 200, 'phần')).toEqual({ qty: 1, unit: 'đĩa', grams: 200 });
    expect(servingFromLabel('2', null, 'phần')).toEqual({ qty: 2, unit: 'phần', grams: null });
    expect(servingFromLabel('40 g', 999, 'phần')).toEqual({ qty: 40, unit: 'g', grams: 40 });
    expect(servingFromLabel('250 ml', null, 'phần')).toEqual({ qty: 250, unit: 'ml', grams: 250, liquid: true });
  });
});

describe('saved food names with a serving', () => {
  it('round-trips the serving through the name', () => {
    const name = encodeSavedFoodName('Bánh cuốn nhà làm', { qty: 1, unit: 'đĩa', grams: 200 });
    expect(name).toBe('Bánh cuốn nhà làm (1 đĩa · 200 g)');
    expect(decodeSavedFoodName(name)).toEqual({ name: 'Bánh cuốn nhà làm', serving: { qty: 1, unit: 'đĩa', grams: 200 } });

    const granola = encodeSavedFoodName('Granola', { qty: 40, unit: 'g', grams: 40 });
    expect(granola).toBe('Granola (40 g)');
    expect(decodeSavedFoodName(granola).serving).toEqual({ qty: 40, unit: 'g', grams: 40 });

    const half = encodeSavedFoodName('Sinh tố', { qty: 1.5, unit: 'ly', grams: 450, liquid: true });
    expect(half).toBe('Sinh tố (1,5 ly · 450 ml)');
    expect(decodeSavedFoodName(half).serving).toEqual({ qty: 1.5, unit: 'ly', grams: 450, liquid: true });
  });

  it('keeps names without a serving as they are', () => {
    expect(encodeSavedFoodName('  Cơm   gà  ', null)).toBe('Cơm gà');
    expect(decodeSavedFoodName('Cơm (nhà nấu)')).toEqual({ name: 'Cơm (nhà nấu)', serving: null });
    expect(decodeSavedFoodName('Phở bò')).toEqual({ name: 'Phở bò', serving: null });
    expect(decodeSavedFoodName('Bánh bao (2 cái)').serving).toEqual({ qty: 2, unit: 'cái', grams: null });
  });

  it('stays within 120 characters', () => {
    const long = encodeSavedFoodName('x'.repeat(200), { qty: 1, unit: 'đĩa', grams: 200 });
    expect(long.length).toBeLessThanOrEqual(120);
    expect(long.endsWith('(1 đĩa · 200 g)')).toBe(true);
  });
});
