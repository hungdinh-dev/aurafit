import {
  averageBp,
  bpCategory,
  bpMetadata,
  bpTone,
  isPlausibleBp,
  parseBpMetadata,
  waistStatus,
  waistToHeight,
} from './measures';

describe('blood pressure (ESC/ESH 2018)', () => {
  it('uses the higher of the two categories', () => {
    expect(bpCategory(115, 75)).toBe('optimal');
    expect(bpCategory(125, 75)).toBe('normal');
    expect(bpCategory(118, 82)).toBe('normal');
    expect(bpCategory(132, 70)).toBe('high_normal');
    expect(bpCategory(120, 92)).toBe('grade1');
    expect(bpCategory(165, 95)).toBe('grade2');
    expect(bpCategory(150, 112)).toBe('grade3');
    expect(bpTone('normal')).toBe('good');
    expect(bpTone('high_normal')).toBe('warn');
    expect(bpTone('grade1')).toBe('bad');
  });

  it('validates readings', () => {
    expect(isPlausibleBp(120, 80)).toBe(true);
    expect(isPlausibleBp(80, 120)).toBe(false);
    expect(isPlausibleBp(400, 80)).toBe(false);
  });

  it('metadata and averages', () => {
    expect(bpMetadata({ diastolic: 79.6, pulse: 71.2, arm: 'left', note: ' sáng ' })).toEqual({
      diastolic: 80,
      pulse: 71,
      arm: 'left',
      note: 'sáng',
    });
    expect(parseBpMetadata({ diastolic: 80, arm: 'up' })).toEqual({ diastolic: 80, pulse: null, arm: null, note: null });
    expect(parseBpMetadata({})).toBeNull();
    expect(averageBp([])).toBeNull();
    expect(
      averageBp([
        { systolic: 120, diastolic: 80, local_date: 'a' },
        { systolic: 131, diastolic: 85, local_date: 'b' },
      ]),
    ).toEqual({
      systolic: 126,
      diastolic: 83,
      count: 2,
    });
  });
});

describe('waist (IDF 2006, Asian cut-offs)', () => {
  it('90 cm men, 80 cm women, nothing without sex', () => {
    expect(waistStatus(89, 'male')).toBe('below');
    expect(waistStatus(90, 'male')).toBe('above');
    expect(waistStatus(80, 'female')).toBe('above');
    expect(waistStatus(95, null)).toBeNull();
    expect(waistToHeight(85, 170)).toBe(0.5);
    expect(waistToHeight(85, null)).toBeNull();
  });
});
