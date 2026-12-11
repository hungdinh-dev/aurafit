import { parseCreateFood, parseQuickAdd, readNumber, type CreateFoodFields } from '../manualForm';
import { formatDecimal, parseDecimal } from '../numberInput';

describe('parseDecimal', () => {
  it('reads both decimal separators', () => {
    expect(parseDecimal('1,5')).toBe(1.5);
    expect(parseDecimal('1.5')).toBe(1.5);
    expect(parseDecimal('12,25', 'en-US')).toBe(12.25);
    expect(parseDecimal(' 250 ')).toBe(250);
    expect(parseDecimal(',5')).toBe(0.5);
  });

  it('reads thousands separators', () => {
    expect(parseDecimal('1.200')).toBe(1200);
    expect(parseDecimal('1.200', 'en-US')).toBe(1.2);
    expect(parseDecimal('1.234,5')).toBe(1234.5);
    expect(parseDecimal('1,234.5', 'en-US')).toBe(1234.5);
    expect(parseDecimal('0.500')).toBe(0.5);
  });

  it('reads halves', () => {
    expect(parseDecimal('½')).toBe(0.5);
    expect(parseDecimal('1½')).toBe(1.5);
    expect(parseDecimal('1,5½')).toBeNull();
  });

  it('rejects text', () => {
    expect(parseDecimal('')).toBeNull();
    expect(parseDecimal('abc')).toBeNull();
    expect(parseDecimal('1,2,3')).toBeNull();
    expect(parseDecimal('-5')).toBeNull();
    expect(parseDecimal('.')).toBeNull();
  });

  it('formats for an input field', () => {
    expect(formatDecimal(1.5)).toBe('1,5');
    expect(formatDecimal(1.5, 'en-US')).toBe('1.5');
    expect(formatDecimal(2)).toBe('2');
    expect(formatDecimal(1 / 3)).toBe('0,33');
    expect(formatDecimal(Number.NaN)).toBe('');
  });
});

describe('readNumber', () => {
  it('treats empty as no value and checks limits', () => {
    expect(readNumber('', 'kcal', 'vi-VN')).toEqual({ value: null, error: null });
    expect(readNumber('450', 'kcal', 'vi-VN')).toEqual({ value: 450, error: null });
    expect(readNumber('9000', 'kcal', 'vi-VN')).toEqual({ value: null, error: 'tooHigh' });
    expect(readNumber('x', 'protein', 'vi-VN')).toEqual({ value: null, error: 'invalid' });
  });
});

describe('parseQuickAdd', () => {
  const empty = { name: '', kcal: '', protein: '', carb: '', fat: '' };

  it('needs kcal or a macro', () => {
    const res = parseQuickAdd(empty, 'vi-VN');
    expect(res.nutrients).toBeNull();
    expect(res.errors.kcal).toBe('required');
  });

  it('takes kcal as typed', () => {
    const res = parseQuickAdd({ ...empty, name: '  Bánh  bò ', kcal: '350' }, 'vi-VN');
    expect(res.name).toBe('Bánh bò');
    expect(res.nutrients).toMatchObject({ kcal: 350, protein_g: 0, carb_g: 0, fat_g: 0 });
    expect(res.kcalFromMacros).toBe(false);
  });

  it('computes kcal from the macros (4 / 4 / 9)', () => {
    const res = parseQuickAdd({ ...empty, protein: '30', carb: '40,5', fat: '10' }, 'vi-VN');
    expect(res.nutrients).toMatchObject({ kcal: 372, protein_g: 30, carb_g: 40.5, fat_g: 10 });
    expect(res.kcalFromMacros).toBe(true);
  });

  it('flags macros that do not match the kcal', () => {
    expect(parseQuickAdd({ ...empty, kcal: '200', protein: '30', carb: '40', fat: '10' }, 'vi-VN').mismatchKcal).toBe(370);
    expect(parseQuickAdd({ ...empty, kcal: '370', protein: '30', carb: '40', fat: '10' }, 'vi-VN').mismatchKcal).toBeNull();
  });

  it('blocks invalid fields', () => {
    const res = parseQuickAdd({ ...empty, kcal: '300', fat: 'abc' }, 'vi-VN');
    expect(res.nutrients).toBeNull();
    expect(res.errors).toEqual({ fat: 'invalid' });
  });
});

describe('parseCreateFood', () => {
  const base: CreateFoodFields = {
    name: 'Bánh cuốn nhà làm',
    serving: '',
    grams: '',
    kcal: '380',
    protein: '12',
    carb: '60',
    fat: '10',
    fiber: '',
    sugar: '',
    sodium: '',
  };

  it('saves a food with a serving and weight in its name', () => {
    const res = parseCreateFood({ ...base, serving: '1 đĩa', grams: '200' }, 'vi-VN', 'phần');
    expect(res.valid).toBe(true);
    expect(res.serving).toEqual({ qty: 1, unit: 'đĩa', grams: 200 });
    expect(res.savedName).toBe('Bánh cuốn nhà làm (1 đĩa · 200 g)');
    expect(res.nutrients).toMatchObject({ kcal: 380, protein_g: 12, carb_g: 60, fat_g: 10, fiber_g: 0 });
  });

  it('keeps a plain name for "1 phần" without weight', () => {
    expect(parseCreateFood(base, 'vi-VN', 'phần')).toMatchObject({ serving: null, savedName: 'Bánh cuốn nhà làm', valid: true });
    expect(parseCreateFood({ ...base, serving: '1 phần' }, 'vi-VN', 'phần')).toMatchObject({ serving: null, valid: true });
  });

  it('uses the weight alone as one serving', () => {
    const res = parseCreateFood({ ...base, grams: '250' }, 'vi-VN', 'phần');
    expect(res.serving).toEqual({ qty: 1, unit: 'phần', grams: 250 });
    expect(res.savedName).toBe('Bánh cuốn nhà làm (1 phần · 250 g)');
  });

  it('reads weight servings and a number-only label', () => {
    expect(parseCreateFood({ ...base, name: 'Granola', serving: '40 g' }, 'vi-VN', 'phần')).toMatchObject({
      serving: { qty: 40, unit: 'g', grams: 40 },
      savedName: 'Granola (40 g)',
    });
    expect(parseCreateFood({ ...base, serving: '2' }, 'vi-VN', 'phần').serving).toEqual({ qty: 2, unit: 'phần', grams: null });
  });

  it('reports missing and invalid fields', () => {
    const res = parseCreateFood({ ...base, name: ' ', kcal: '', protein: '', carb: '', fat: '', grams: '0' }, 'vi-VN', 'phần');
    expect(res.valid).toBe(false);
    expect(res.nameError).toBe('required');
    expect(res.gramsError).toBe('invalid');
    expect(res.errors.kcal).toBe('required');
    expect(parseCreateFood({ ...base, sodium: '50000' }, 'vi-VN', 'phần').errors.sodium).toBe('tooHigh');
  });
});
