import {
  bodyChange,
  bodyConfidence,
  bodySeriesKey,
  bodyState,
  checkBodyExtras,
  checkBodyMain,
  completeBodyMain,
  linkWeightByDefault,
  oddMuscle,
  offerProfileBodyFat,
  remeasureOn,
  strengthDirection,
  weightDirection,
  type BodyMain,
} from './bodyComposition';

// Invented numbers.
const SHEET: BodyMain = { weightKg: 73.1, fatKg: 15.3, fatPct: 20.9, leanKg: 57.8, muscleKg: 32.1 };

describe('numbers of one sheet (HLT-15)', () => {
  it('accepts a sheet that adds up', () => {
    expect(checkBodyMain(SHEET)).toEqual({ state: 'ok' });
    expect(checkBodyMain({ ...SHEET, fatKg: null })).toEqual({ state: 'incomplete' });
  });

  it('names the mistyped number and what it should be', () => {
    expect(checkBodyMain({ ...SHEET, weightKg: 71.3 })).toEqual({ state: 'one', key: 'weightKg', expected: 73.1 });
    expect(checkBodyMain({ ...SHEET, fatKg: 13.5 })).toEqual({ state: 'one', key: 'fatKg', expected: 15.3 });
    expect(checkBodyMain({ ...SHEET, leanKg: 75.8 })).toEqual({ state: 'one', key: 'leanKg', expected: 57.8 });
    expect(checkBodyMain({ ...SHEET, fatPct: 29.9 })).toEqual({ state: 'one', key: 'fatPct', expected: 20.9 });
    expect(checkBodyMain({ ...SHEET, fatKg: 25.3, leanKg: 87.8 })).toEqual({ state: 'many' });
  });

  it('fills the missing numbers and says which', () => {
    const fromPct = completeBodyMain({ ...SHEET, fatKg: null, leanKg: null });
    expect(fromPct.values).toEqual(SHEET);
    expect(fromPct.calculated).toEqual(['fatKg', 'leanKg']);
    const fromLean = completeBodyMain({ ...SHEET, fatKg: null, fatPct: null });
    expect(fromLean.values).toEqual(SHEET);
    // Muscle is never guessed; weight alone gives nothing.
    const alone = { weightKg: 73.1, fatKg: null, fatPct: null, leanKg: null, muscleKg: null };
    expect(completeBodyMain(alone)).toEqual({ values: alone, calculated: [] });
    // A fat-free mass above the weight is an error, not a negative fat mass.
    expect(completeBodyMain({ ...alone, leanKg: 80 }).calculated).toEqual([]);
  });

  it('checks the optional numbers', () => {
    const v = { leanKg: 57.8, muscleKg: 32.1, softLeanKg: 54.4, waterKg: 42.3, proteinKg: 11.5, mineralKg: 4 };
    expect(checkBodyExtras(v)).toEqual([]);
    expect(checkBodyExtras({ ...v, muscleKg: 55 })).toEqual(['muscle_over_soft_lean']);
    expect(checkBodyExtras({ ...v, softLeanKg: 58 })).toEqual(['soft_lean_over_lean']);
    expect(checkBodyExtras({ ...v, waterKg: 24.3 })).toEqual(['parts_not_lean']);
  });

  it('asks about a muscle number far from the last sheet', () => {
    expect(oddMuscle(23.1, 32.6)).toBe(9.5);
    expect(oddMuscle(32.1, 32.6)).toBeNull();
    expect(oddMuscle(32.1, null)).toBeNull();
  });
});

describe('change between two sheets (PRG-09)', () => {
  it('calls one body-fat point noise and the limit itself clear', () => {
    expect(bodyChange('fatPct', 21.9, 20.9)).toEqual({ diff: -1, clear: false, direction: 0 });
    expect(bodyChange('fatKg', 17.8, 15.3)).toEqual({ diff: -2.5, clear: true, direction: -1 });
    expect(bodyChange('muscleKg', 32.1, null)).toBeNull();
  });

  it('keeps one series per device', () => {
    expect(bodySeriesKey('InBody', '270')).toBe(bodySeriesKey(' inbody ', '270'));
    expect(bodySeriesKey('InBody', '270')).not.toBe(bodySeriesKey('VISBODY', 'S30'));
  });

  it('reads the direction table', () => {
    expect(bodyState(-1, 0)).toBe('fat_down_muscle_kept');
    expect(bodyState(-1, 1)).toBe('fat_down_muscle_up');
    expect(bodyState(-1, -1)).toBe('fat_down_muscle_down');
    expect(bodyState(0, 1)).toBe('muscle_up');
    expect(bodyState(1, 1)).toBe('both_up');
    expect(bodyState(1, -1)).toBe('fat_up');
    expect(bodyState(0, 0)).toBe('unclear');
    expect(bodyState(0, -1)).toBe('muscle_down');
  });

  it('needs a second signal to be likely', () => {
    const none = { weight: null, waist: null, strength: null };
    expect(bodyConfidence('fat_down_muscle_kept', none)).toBe('early');
    expect(bodyConfidence('fat_down_muscle_kept', { ...none, weight: -1 })).toBe('likely');
    expect(bodyConfidence('fat_down_muscle_kept', { ...none, weight: 1 })).toBe('early');
    expect(bodyConfidence('fat_down_muscle_up', { ...none, waist: -1 })).toBe('early');
    expect(bodyConfidence('unclear', { ...none, weight: -1 })).toBe('none');
  });

  it('reads weight and strength', () => {
    expect(weightDirection(77.2, 73.1, 76)).toBe(-1);
    expect(weightDirection(73.1, 73.2, 28)).toBe(0);
    expect(weightDirection(73.1, 72, 3)).toBeNull();
    expect(strengthDirection(new Map([['a', 100], ['b', 50]]), new Map([['a', 108], ['b', 53]]))).toBe(1);
    expect(strengthDirection(new Map([['a', 100]]), new Map([['a', 98]]))).toBe(0);
    expect(strengthDirection(new Map([['a', 100]]), new Map([['b', 98]]))).toBeNull();
  });
});

describe('links to the rest of the app', () => {
  it('suggests the next measurement and the weight switch', () => {
    expect(remeasureOn('2026-12-19')).toBe('2027-01-16');
    expect(linkWeightByDefault('2026-12-19', ['2026-12-10'])).toBe(false);
    expect(linkWeightByDefault('2026-12-19', ['2026-12-04'])).toBe(true);
    expect(linkWeightByDefault('2026-12-19', [])).toBe(true);
  });

  it('offers the profile update only when it is not noise around the plan mark', () => {
    const base = { sex: 'male' as const, previousScanPct: null };
    expect(offerProfileBodyFat({ ...base, profilePct: 26, scanPct: 20.9 })).toBe(true);
    expect(offerProfileBodyFat({ ...base, profilePct: 26, scanPct: 24 })).toBe(false);
    expect(offerProfileBodyFat({ ...base, profilePct: 26, scanPct: 24, previousScanPct: 24.5 })).toBe(true);
    expect(offerProfileBodyFat({ ...base, profilePct: 22, scanPct: 20 })).toBe(true);
    expect(offerProfileBodyFat({ ...base, profilePct: 21, scanPct: 20.9 })).toBe(false);
    expect(offerProfileBodyFat({ ...base, sex: null, profilePct: 26, scanPct: 20 })).toBe(false);
  });
});
