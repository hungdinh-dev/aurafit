import { moneyText, pctText, qtyText, signed, weightText } from '../format';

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
