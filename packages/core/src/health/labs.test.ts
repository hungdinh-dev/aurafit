import {
  LAB_ENTRY_UNITS,
  LAB_TESTS,
  fromCanonicalLab,
  isPlausibleLab,
  labCategory,
  labMetadata,
  labRangeFlag,
  nonHdl,
  parseLabMetadata,
  toCanonicalLab,
} from './labs';

describe('lab results', () => {
  it('converts mg/dL to mmol/L and back', () => {
    expect(toCanonicalLab('ldl', 130, 'mg/dL')).toBeCloseTo(3.362, 2);
    expect(fromCanonicalLab('ldl', 3.36, 'mg/dL')).toBe(130);
    expect(toCanonicalLab('triglycerides', 150, 'mg/dL')).toBeCloseTo(1.694, 2);
    expect(toCanonicalLab('fasting_glucose', 126, 'mg/dL')).toBeCloseTo(6.99, 1);
    expect(toCanonicalLab('uric_acid', 7, 'mg/dL')).toBeCloseTo(416.4, 0);
    expect(toCanonicalLab('hba1c', 6.1, '%')).toBe(6.1);
    expect(() => toCanonicalLab('hba1c', 6, 'mg/dL')).toThrow(RangeError);
  });

  it('round-trips every test in every entry unit', () => {
    for (const test of LAB_TESTS) {
      for (const unit of LAB_ENTRY_UNITS[test]) {
        const canonical = toCanonicalLab(test, 100, unit);
        expect(Number.isFinite(canonical)).toBe(true);
        expect(fromCanonicalLab(test, canonical, unit)).toBeCloseTo(100, 0);
      }
    }
  });

  it('ATP III lipid categories at the published cut-offs', () => {
    const mmol = (mg: number) => toCanonicalLab('ldl', mg, 'mg/dL');
    expect(labCategory('ldl', mmol(99))?.level).toBe('optimal');
    expect(labCategory('ldl', mmol(100))?.level).toBe('near_optimal');
    expect(labCategory('ldl', mmol(130))?.level).toBe('borderline');
    expect(labCategory('ldl', mmol(160))?.level).toBe('high');
    expect(labCategory('ldl', mmol(190))?.level).toBe('very_high');
    expect(labCategory('total_cholesterol', toCanonicalLab('total_cholesterol', 240, 'mg/dL'))?.level).toBe('high');
    expect(labCategory('hdl', toCanonicalLab('hdl', 39, 'mg/dL'))).toMatchObject({ level: 'low', tone: 'bad' });
    expect(labCategory('hdl', toCanonicalLab('hdl', 60, 'mg/dL'))?.level).toBe('protective');
    expect(labCategory('triglycerides', toCanonicalLab('triglycerides', 200, 'mg/dL'))?.level).toBe('high');
  });

  it('ADA glucose / HbA1c categories', () => {
    expect(labCategory('fasting_glucose', 5.5)?.level).toBe('normal');
    expect(labCategory('fasting_glucose', 5.6)?.level).toBe('prediabetes');
    expect(labCategory('fasting_glucose', 7.0)?.level).toBe('diabetes_range');
    expect(labCategory('hba1c', 5.6)?.level).toBe('normal');
    expect(labCategory('hba1c', 5.7)?.level).toBe('prediabetes');
    expect(labCategory('hba1c', 6.5)).toMatchObject({ level: 'diabetes_range', basis: 'ada' });
    expect(labCategory('uric_acid', 400)).toBeNull();
  });

  it('lab reference range wins when given', () => {
    expect(labRangeFlag(3.2, null, 3.4)).toBe('in_range');
    expect(labRangeFlag(3.6, null, 3.4)).toBe('high');
    expect(labRangeFlag(0.8, 0.9, null)).toBe('low');
    expect(labRangeFlag(1, null, null)).toBeNull();
  });

  it('metadata round trip', () => {
    const meta = labMetadata({ test: 'ldl', entered_value: 130, entered_unit: 'mg/dL', ref_high: 3.4, lab: ' Lab A ', note: '' });
    expect(meta).toEqual({ test: 'ldl', entered_value: 130, entered_unit: 'mg/dL', ref_high: 3.4, lab: 'Lab A' });
    expect(parseLabMetadata(meta)).toMatchObject({ test: 'ldl', entered_unit: 'mg/dL', ref_low: null, ref_high: 3.4 });
    expect(parseLabMetadata({ test: 'vitamin_x' })).toBeNull();
    expect(parseLabMetadata(null)).toBeNull();
  });

  it('plausibility and non-HDL', () => {
    expect(isPlausibleLab('ldl', 3.4)).toBe(true);
    expect(isPlausibleLab('ldl', 130)).toBe(false);
    expect(nonHdl(5.2, 1.3)).toBe(3.9);
    expect(nonHdl(null, 1.3)).toBeNull();
  });
});
