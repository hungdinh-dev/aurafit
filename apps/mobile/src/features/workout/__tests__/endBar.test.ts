import { barFraction, labelCentre, showsEndLabel } from '../components/endBar';

const from = '2026-12-29T11:00:00.000Z';
const to = '2026-12-29T15:00:00.000Z';

describe('end question bar', () => {
  it('places a time between start and pressed, clamped to the bar', () => {
    expect(barFraction('2026-12-29T13:00:00.000Z', from, to)).toBe(0.5);
    expect(barFraction('2026-12-29T10:00:00.000Z', from, to)).toBe(0);
    expect(barFraction('2026-12-29T16:00:00.000Z', from, to)).toBe(1);
    expect(barFraction(to, from, from)).toBe(0);
  });

  it('keeps labels clear of the two ends', () => {
    expect(showsEndLabel(0.5)).toBe(true);
    expect(showsEndLabel(0.95)).toBe(false);
    expect(showsEndLabel(0.05)).toBe(false);
    expect(labelCentre(0.99)).toBe(0.83);
    expect(labelCentre(0.01)).toBe(0.17);
  });
});
