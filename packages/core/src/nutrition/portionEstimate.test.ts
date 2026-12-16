import { energyShares, estimateServingGrams, shareGap } from './portionEstimate';

// Values as published by Viện Dinh dưỡng (dish per serving, food per 100 g).
const chaQueDish = { kcal: 108, protein_g: 4.2, carb_g: 0, fat_g: 10.1 };
const chaQue100 = { kcal: 339, protein_g: 18.3, carb_g: 1.1, fat_g: 29, grams: 100 };
const banhBeoHaiPhong = { kcal: 451.1, protein_g: 19, carb_g: 55.1, fat_g: 17.2 };
const banhBeo100 = { kcal: 118, protein_g: 1.8, carb_g: 18.15, fat_g: 4.2, grams: 100 };

describe('energyShares', () => {
  it('splits energy into protein, carb and fat', () => {
    const s = energyShares({ kcal: 100, protein_g: 5, carb_g: 10, fat_g: 4 })!;
    expect(s.map((x) => Math.round(x * 100))).toEqual([20, 40, 36]);
  });
  it('is null for unknown macros, tiny energy or macros that do not add up', () => {
    expect(energyShares({ kcal: 100, protein_g: null, carb_g: 10, fat_g: 4 })).toBeNull();
    expect(energyShares({ kcal: 10, protein_g: 1, carb_g: 1, fat_g: 0.2 })).toBeNull();
    // Khoai tây chiên · Hải Phòng: 372 kcal but P 4.6 C 50.6 F 4.6 → 262 kcal of macros.
    expect(energyShares({ kcal: 372.1, protein_g: 4.6, carb_g: 50.6, fat_g: 4.6 })).toBeNull();
  });
});

describe('estimateServingGrams', () => {
  it('borrows the weight of the same food per 100 g when the shares agree', () => {
    expect(shareGap(chaQueDish, chaQue100)).toBeLessThan(0.08);
    expect(estimateServingGrams(chaQueDish, [chaQue100])?.grams).toBe(32);
  });

  it('refuses a reference that is a different dish', () => {
    expect(shareGap(banhBeoHaiPhong, banhBeo100)).toBeGreaterThan(0.08);
    expect(estimateServingGrams(banhBeoHaiPhong, [banhBeo100])).toBeNull();
  });

  it('picks the closest reference', () => {
    const builtin = { kcal: 216, protein_g: 8.4, carb_g: 0, fat_g: 20.2, grams: 70 };
    const best = estimateServingGrams(chaQueDish, [chaQue100, builtin])!;
    expect(best.ref).toBe(builtin);
    expect(best.grams).toBe(35);
  });

  it('skips estimates outside a plausible weight', () => {
    const dense = { kcal: 900, protein_g: 0, carb_g: 0, fat_g: 100, grams: 100 };
    expect(estimateServingGrams({ kcal: 30, protein_g: 0, carb_g: 0, fat_g: 3.3 }, [dense])).toBeNull();
  });
});
