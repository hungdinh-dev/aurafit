import {
  alcoholGrams,
  extraDaySummary,
  levelAgainst,
  roundExtras,
  satFatEnergyShare,
  satFatLimitG,
  scaleExtras,
  standardDrinks,
  sumExtras,
  sumExtrasStrict,
  toExtras,
  topContributors,
} from './extras';

describe('extra nutrients', () => {
  it('keeps unknown as null, never 0', () => {
    expect(toExtras({ sat_fat_g: 2, cholesterol_mg: undefined })).toEqual({
      sat_fat_g: 2,
      cholesterol_mg: null,
      caffeine_mg: null,
      alcohol_g: null,
    });
    expect(scaleExtras({ cholesterol_mg: 185, caffeine_mg: null }, 2)).toMatchObject({ cholesterol_mg: 370, caffeine_mg: null });
    expect(toExtras({ sat_fat_g: Number.NaN }).sat_fat_g).toBeNull();
    expect(toExtras({ sat_fat_g: -3 }).sat_fat_g).toBe(0);
  });

  it('rounds like the columns', () => {
    expect(roundExtras({ sat_fat_g: 3.456, cholesterol_mg: 184.6, caffeine_mg: 95.4, alcohol_g: 13.96 })).toEqual({
      sat_fat_g: 3.5,
      cholesterol_mg: 185,
      caffeine_mg: 95,
      alcohol_g: 14,
    });
  });

  it('sums known values and counts coverage', () => {
    const r = sumExtras([{ cholesterol_mg: 185, sat_fat_g: 1.6 }, { cholesterol_mg: null, sat_fat_g: 4 }, {}]);
    expect(r.totals.cholesterol_mg).toBe(185);
    expect(r.known.cholesterol_mg).toBe(1);
    expect(r.totals.sat_fat_g).toBeCloseTo(5.6);
    expect(r.known.sat_fat_g).toBe(2);
    expect(r.count).toBe(3);
  });

  it('strict sum is unknown when one part is unknown', () => {
    expect(sumExtrasStrict([{ cholesterol_mg: 10 }, { cholesterol_mg: 20 }]).cholesterol_mg).toBe(30);
    expect(sumExtrasStrict([{ cholesterol_mg: 10 }, {}]).cholesterol_mg).toBeNull();
    expect(sumExtrasStrict([]).cholesterol_mg).toBeNull();
  });

  it('WHO saturated fat limit = 10 % of energy', () => {
    expect(satFatLimitG(2000)).toBe(22.2);
    expect(satFatLimitG(1800)).toBe(20);
    expect(satFatLimitG(0)).toBe(0);
    expect(satFatLimitG(null)).toBe(0);
    expect(satFatEnergyShare(20, 1800)).toBeCloseTo(0.1);
    expect(satFatEnergyShare(5, 0)).toBeNull();
  });

  it('standard drinks of 10 g', () => {
    expect(standardDrinks(14)).toBe(1.4);
    expect(standardDrinks(null)).toBe(0);
    // 330 ml beer at 5 % ≈ 13 g alcohol.
    expect(alcoholGrams(330, 5)).toBe(13);
    expect(alcoholGrams(0, 5)).toBe(0);
  });

  it('levels against a limit', () => {
    expect(levelAgainst(10, null)).toBe('none');
    expect(levelAgainst(10, 100)).toBe('ok');
    expect(levelAgainst(80, 100)).toBe('near');
    expect(levelAgainst(101, 100)).toBe('over');
  });

  it('day summary: no default cholesterol limit, caffeine 400 mg', () => {
    const s = extraDaySummary([{ cholesterol_mg: 370, caffeine_mg: 190, sat_fat_g: 25 }, { alcohol_g: 26 }], { kcalBasis: 2000 });
    expect(s.cholesterol).toMatchObject({ mg: 370, limitMg: null, level: 'none', known: 1 });
    expect(s.caffeine).toMatchObject({ mg: 190, limitMg: 400, level: 'ok' });
    expect(s.satFat).toMatchObject({ g: 25, limitG: 22.2, level: 'over' });
    expect(s.alcohol).toMatchObject({ g: 26, drinks: 2.6 });
    const personal = extraDaySummary([{ cholesterol_mg: 250 }], { kcalBasis: 2000, cholesterolLimitMg: 300 });
    expect(personal.cholesterol).toMatchObject({ limitMg: 300, level: 'near' });
  });

  it('top contributors', () => {
    const items = [
      { name: 'trứng', cholesterol_mg: 370 },
      { name: 'cơm', cholesterol_mg: 0 },
      { name: 'tôm', cholesterol_mg: 150 },
      { name: '?', cholesterol_mg: null },
    ];
    expect(topContributors(items, 'cholesterol_mg').map((i) => i.name)).toEqual(['trứng', 'tôm']);
  });
});
