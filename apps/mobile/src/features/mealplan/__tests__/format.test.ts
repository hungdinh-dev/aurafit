import { createInstance } from 'i18next';

import en from '@/i18n/en/mealplan.json';
import vi from '@/i18n/vi/mealplan.json';

import { marketText, moneyText, pctText, qtyText, signed, weightText } from '../format';

describe('meal plan format helpers', () => {
  it('writes quarters and halves as fractions', () => {
    expect(qtyText(0.75, ',')).toBe('¾');
    expect(qtyText(1.5, ',')).toBe('1½');
    expect(qtyText(2, ',')).toBe('2');
    expect(qtyText(0.25, '.')).toBe('¼');
    expect(qtyText(1.2, ',')).toBe('1,2');
    expect(qtyText(1.2, '.')).toBe('1.2');
    expect(qtyText(0, ',')).toBe('0');
  });

  it('switches to kg / l from 1 000 g', () => {
    expect(weightText(275.4, false, 'vi')).toBe('275 g');
    expect(weightText(1250, false, 'vi')).toBe('1,3 kg');
    expect(weightText(400, true, 'en')).toBe('400 ml');
    expect(weightText(1500, true, 'en')).toBe('1.5 l');
  });

  it('rounds money to 1 000 ₫', () => {
    expect(moneyText(149_600, 'en')).toBe('150,000 ₫');
  });

  it('signs deviations with a real minus', () => {
    expect(pctText(0.031, 'en')).toBe('+3%');
    expect(pctText(-0.02, 'vi')).toBe('−2 %');
    expect(pctText(0.001, 'vi')).toBe('0 %');
    expect(signed(-4.6)).toBe('−5');
    expect(signed(12)).toBe('+12');
    expect(signed(0.2)).toBe('0');
  });
});

describe('market amounts', () => {
  const make = async (lng: 'vi' | 'en') => {
    const i18n = createInstance();
    await i18n.init({
      lng,
      resources: {
        vi: { mealplan: vi },
        en: { mealplan: en },
      },
      interpolation: { escapeValue: false },
    });
    return i18n.t as unknown as Parameters<typeof marketText>[1];
  };

  it('keeps fractions of one singular and always names a unit in English', async () => {
    const t = await make('en');
    expect(marketText({ unit: 'head', qty: 0.5 }, t, 'en')).toBe('½ head');
    expect(marketText({ unit: 'head', qty: 2 }, t, 'en')).toBe('2 heads');
    expect(marketText({ unit: 'fruit', qty: 4.5 }, t, 'en')).toBe('4½ pcs');
    expect(marketText({ unit: 'bulb', qty: 0.5 }, t, 'en')).toBe('½ pc');
  });

  it('uses Vietnamese counters', async () => {
    const t = await make('vi');
    expect(marketText({ unit: 'fruit', qty: 4.5 }, t, 'vi')).toBe('4½ quả');
    expect(marketText({ unit: 'head', qty: 0.5 }, t, 'vi')).toBe('½ cái');
  });
});
