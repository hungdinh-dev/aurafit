import {
  amountFor,
  availableUnits,
  canStep,
  factorFor,
  foldText,
  formatAmount,
  gramsPerUnit,
  parsePortionText,
  portionRef,
  portionTextFor,
  quickAmounts,
  stepAmount,
  storableFactor,
  type PortionUnit,
} from '../portion';

const VI: Record<PortionUnit, string> = {
  serving: 'phần',
  largeBowl: 'tô',
  bowl: 'bát',
  plate: 'đĩa',
  cup: 'cốc',
  piece: 'miếng',
  gram: 'g',
};
const label = (u: PortionUnit) => VI[u];

describe('foldText', () => {
  it('drops Vietnamese diacritics and đ', () => {
    expect(foldText('Cơm tấm sườn Đặc biệt')).toBe('com tam suon dac biet');
    expect(foldText('Phở bò')).toBe('pho bo');
  });
});

describe('parsePortionText', () => {
  it('reads AI portions in Vietnamese and English', () => {
    expect(parsePortionText('1 tô vừa (~550 g)')).toEqual({ count: 1, unit: 'largeBowl', grams: 550 });
    expect(parsePortionText('1 đĩa (≈ 380 g)')).toEqual({ count: 1, unit: 'plate', grams: 380 });
    expect(parsePortionText('2 chén')).toEqual({ count: 2, unit: 'bowl', grams: null });
    expect(parsePortionText('1 ly 500 ml')).toEqual({ count: 1, unit: 'cup', grams: 500 });
    expect(parsePortionText('1 bowl')).toEqual({ count: 1, unit: 'bowl', grams: null });
    expect(parsePortionText('1 medium bowl (~550 g)')).toEqual({ count: 1, unit: 'bowl', grams: 550 });
    expect(parsePortionText('2 cái')).toEqual({ count: 2, unit: 'piece', grams: null });
    expect(parsePortionText('1 quả (~50 g)')).toEqual({ count: 1, unit: 'piece', grams: 50 });
    expect(parsePortionText('3 chiếc')).toMatchObject({ count: 3, unit: 'piece' });
    expect(parsePortionText('rau cải luộc')).toEqual({ count: null, unit: null, grams: null });
    expect(parsePortionText('100 g rau cải')).toEqual({ count: 100, unit: 'gram', grams: 100 });
  });

  it('reads fractions, grams-only and unknown units', () => {
    expect(parsePortionText('1½ đĩa (≈ 570 g)')).toEqual({ count: 1.5, unit: 'plate', grams: 570 });
    expect(parsePortionText('1,5 bát')).toMatchObject({ count: 1.5, unit: 'bowl' });
    expect(parsePortionText('1/2 tô')).toMatchObject({ count: 0.5, unit: 'largeBowl' });
    expect(parsePortionText('150 g')).toEqual({ count: 150, unit: 'gram', grams: 150 });
    expect(parsePortionText('2 muỗng canh')).toEqual({ count: 2, unit: null, grams: null });
    expect(parsePortionText(null)).toEqual({ count: null, unit: null, grams: null });
  });
});

describe('portionRef', () => {
  it('is the described portion when quantity is 1', () => {
    expect(portionRef('1 đĩa (≈ 380 g)')).toEqual({ unit: 'plate', count: 1, grams: 380 });
  });

  it('divides by the stored quantity (text describes quantity × reference)', () => {
    expect(portionRef('1½ đĩa (≈ 570 g)', { quantity: 1.5 })).toEqual({ unit: 'plate', count: 1, grams: 380 });
  });

  it('treats a missing text as one serving and an unknown unit as the whole text', () => {
    expect(portionRef(null, { quantity: 2 })).toEqual({ unit: 'serving', count: 1, grams: null });
    expect(portionRef('2 muỗng canh')).toEqual({ unit: 'serving', count: 1, grams: null });
  });

  it('uses the AI grams when the text has none', () => {
    expect(portionRef('1 tô', { aiGrams: 600 })).toEqual({ unit: 'largeBowl', count: 1, grams: 600 });
  });
});

describe('unit conversion', () => {
  const comTam = portionRef('1 đĩa (≈ 350 g)');

  it('offers every unit only when the weight is known', () => {
    expect(availableUnits(comTam)).toEqual(['largeBowl', 'bowl', 'plate', 'cup', 'piece', 'gram']);
    expect(availableUnits(portionRef('1 tô'))).toEqual(['largeBowl']);
    expect(availableUnits(portionRef('1 phần (~300 g)'))).toContain('serving');
  });

  it('uses the dish weight for its own unit and defaults for the others', () => {
    expect(gramsPerUnit('plate', comTam)).toBe(350);
    expect(gramsPerUnit('bowl', comTam)).toBe(180);
    expect(gramsPerUnit('gram', comTam)).toBe(1);
  });

  it('keeps the amount of food when switching units', () => {
    const factor = factorFor('plate', 1.5, comTam);
    expect(factor).toBe(1.5);
    expect(amountFor('gram', factor, comTam)).toBe(525);
    expect(factorFor('gram', 175, comTam)).toBe(0.5);
    expect(amountFor('bowl', 1, comTam)).toBeCloseTo(350 / 180);
  });

  it('rescales a dish described in pieces', () => {
    const ref = portionRef('2 miếng (~100 g)');
    expect(factorFor('piece', 3, ref)).toBe(1.5);
    expect(gramsPerUnit('piece', ref)).toBe(50);
  });
});

describe('stepper and quick amounts', () => {
  it('steps to the next / previous half unit', () => {
    expect(stepAmount('plate', 1, 1)).toBe(1.5);
    expect(stepAmount('plate', 1.3, 1)).toBe(1.5);
    expect(stepAmount('plate', 1.3, -1)).toBe(1);
    expect(stepAmount('plate', 0.5, -1)).toBe(0.5);
    expect(canStep('plate', 0.5, -1)).toBe(false);
  });

  it('steps grams by 10 within limits', () => {
    expect(stepAmount('gram', 175, 1)).toBe(180);
    expect(stepAmount('gram', 175, -1)).toBe(170);
    expect(stepAmount('gram', 10, -1)).toBe(10);
  });

  it('offers ½ · 1 · 1½ · 2', () => {
    const ref = portionRef('1 đĩa (≈ 350 g)');
    expect(quickAmounts('plate', ref)).toEqual([0.5, 1, 1.5, 2]);
    expect(quickAmounts('gram', ref)).toEqual([175, 350, 525, 700]);
  });
});

describe('formatting', () => {
  it('shows halves as fractions', () => {
    expect(formatAmount(0.5, 'plate')).toBe('½');
    expect(formatAmount(1.5, 'plate')).toBe('1½');
    expect(formatAmount(2, 'plate')).toBe('2');
    expect(formatAmount(1.94, 'bowl')).toBe('1,9');
    expect(formatAmount(1.94, 'bowl', '.')).toBe('1.9');
    expect(formatAmount(174.6, 'gram')).toBe('175');
  });

  it('builds the stored portion text', () => {
    const ref = portionRef('1 đĩa (≈ 380 g)');
    expect(portionTextFor('plate', 1.5, ref, label)).toBe('1½ đĩa (≈ 570 g)');
    expect(portionTextFor('gram', 200, ref, label)).toBe('200 g');
    expect(portionTextFor('bowl', amountFor('bowl', 1, ref), ref, label)).toBe('≈ 2,1 bát (≈ 380 g)');
    expect(portionTextFor('serving', 2, portionRef(null), label)).toBe('2 phần');
  });

  it('round-trips through portionRef', () => {
    const ref = portionRef('1 đĩa (≈ 380 g)');
    const text = portionTextFor('plate', 1.5, ref, label);
    expect(portionRef(text, { quantity: 1.5 })).toEqual(ref);
  });

  it('clamps factors to the quantity column', () => {
    expect(storableFactor(0.004)).toBe(0.01);
    expect(storableFactor(1.526)).toBe(1.53);
    expect(storableFactor(500)).toBe(99);
    expect(storableFactor(Number.NaN)).toBe(1);
  });
});
