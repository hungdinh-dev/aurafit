import { builtinFoodById } from './foodDb';
import {
  formatQty,
  isWeightServing,
  pluralizeEn,
  servingText,
  servingUnitLabel,
  servingsForGrams,
  weightText,
} from './servings';

const pho = builtinFoodById('pho-bo')!.serving; // 1 tô ≈ 550 g
const chicken = builtinFoodById('uc-ga')!.serving; // 100 g
const coffee = builtinFoodById('ca-phe-sua-da')!.serving; // 1 ly ≈ 200 ml
const quail = builtinFoodById('trung-cut')!.serving; // 5 quả ≈ 50 g

describe('formatQty', () => {
  it('prints halves with ½ and other values with the decimal separator', () => {
    expect(formatQty(1)).toBe('1');
    expect(formatQty(0.5)).toBe('½');
    expect(formatQty(1.5)).toBe('1½');
    expect(formatQty(2)).toBe('2');
    expect(formatQty(1.25)).toBe('1,25');
    expect(formatQty(1.25, '.')).toBe('1.25');
    expect(formatQty(1 / 3)).toBe('0,33');
  });
});

describe('servingText', () => {
  it('describes servings with the weight', () => {
    expect(servingText(pho, 1)).toBe('1 tô (≈ 550 g)');
    expect(servingText(pho, 1.5)).toBe('1½ tô (≈ 825 g)');
    expect(servingText(coffee, 2)).toBe('2 ly (≈ 400 ml)');
    expect(servingText(quail, 2)).toBe('10 quả (≈ 100 g)');
  });

  it('prints only the weight for weight servings', () => {
    expect(isWeightServing(chicken)).toBe(true);
    expect(isWeightServing(pho)).toBe(false);
    expect(servingText(chicken, 1)).toBe('100 g');
    expect(servingText(chicken, 1.5)).toBe('150 g');
  });

  it('uses English units, pluralised, in English', () => {
    expect(servingText(pho, 1, { lang: 'en' })).toBe('1 bowl (≈ 550 g)');
    expect(servingText(pho, 2, { lang: 'en' })).toBe('2 bowls (≈ 1100 g)');
    expect(servingText(pho, 1.5, { lang: 'en' })).toBe('1½ bowls (≈ 825 g)');
    expect(servingUnitLabel(coffee, 3, 'en')).toBe('glasses');
    expect(servingUnitLabel({ qty: 1, unit: 'đĩa', grams: null }, 2, 'en')).toBe('đĩa');
  });

  it('omits an unknown weight', () => {
    expect(servingText({ qty: 1, unit: 'phần', grams: null }, 2)).toBe('2 phần');
  });
});

describe('helpers', () => {
  it('pluralises English units', () => {
    expect(pluralizeEn('glass')).toBe('glasses');
    expect(pluralizeEn('sandwich')).toBe('sandwiches');
    expect(pluralizeEn('slice')).toBe('slices');
    expect(pluralizeEn('tbsp')).toBe('tbsp');
    expect(pluralizeEn('small bowl')).toBe('small bowls');
  });

  it('converts grams to servings', () => {
    expect(servingsForGrams(pho, 275)).toBe(0.5);
    expect(servingsForGrams({ grams: null }, 100)).toBeNull();
    expect(weightText(249.6)).toBe('250 g');
    expect(weightText(250, true)).toBe('250 ml');
  });
});
