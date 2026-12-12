import { sessionEnergy, type SessionEnergyInput } from '../health/cardio';
import { addDays } from '../time';
import {
  ACTIVITY_BONUS_MAX_KCAL,
  ACTIVITY_BONUS_MIN_KCAL,
  ACTIVITY_BONUS_SHARE,
  activityBonus,
  dayActiveKcal,
  dayEnergy,
  deviceUsualFallbackKcal,
  plannedUsualKcal,
  usualActivityKcal,
} from './activityBonus';
import { ACTIVITY_FACTORS, bmr, tdee } from './energy';

// PO persona (research 06 §5): male, 28 y, 172 cm, 74 kg, moderate, "Cấp tốc" plan 1,790 kcal.
const BODY = { sex: 'male', ageYears: 28, heightCm: 172, weightKg: 74 } as const;
const BMR = bmr(BODY);
const ME = { weightKg: 74, bmrKcal: BMR, age: 28, restHr: 62, hrMax: 188 };
const net = (s: Omit<SessionEnergyInput, 'weightKg' | 'bmrKcal'>) => sessionEnergy({ ...ME, ...s }).netKcal;
const GYM_WEEK = [1, 2, 3, 4].map((): SessionEnergyInput => ({ ...ME, activity: 'gym', durationMin: 60 }));

describe('persona', () => {
  it('BMR 1,680 · TDEE 2,604', () => {
    expect(BMR).toBe(1680);
    expect(tdee(BMR, 'moderate')).toBe(2604);
  });
});

describe('usual day (BR-5)', () => {
  it('manual: planned week ÷ 7, rounded to 10 (weights 4 × 60 min ⇒ 756 ÷ 7 ⇒ 110)', () => {
    expect(plannedUsualKcal(GYM_WEEK)).toBe(110);
    expect(plannedUsualKcal([])).toBe(0);
  });

  it('device: (factor − 1.1) × BMR, never negative', () => {
    expect(deviceUsualFallbackKcal(BMR, ACTIVITY_FACTORS.moderate)).toBe(756);
    expect(deviceUsualFallbackKcal(BMR, ACTIVITY_FACTORS.sedentary)).toBe(168);
    expect(deviceUsualFallbackKcal(BMR, 1)).toBe(0);
    expect(deviceUsualFallbackKcal(Number.NaN, 1.55)).toBe(0);
  });

  const today = '2026-12-12';
  const daysBack = (n: number, kcal: (i: number) => number) =>
    Array.from({ length: n }, (_, i) => ({ date: addDays(today, -(i + 1)), activeKcal: kcal(i) }));

  it('mean of the 28 days before today once 14 have data', () => {
    expect(usualActivityKcal({ days: daysBack(13, () => 600), today, fallbackKcal: 756 })).toEqual({
      usualKcal: 756,
      source: 'fallback',
      daysWithData: 13,
    });
    expect(usualActivityKcal({ days: daysBack(14, (i) => (i % 2 ? 600 : 700)), today, fallbackKcal: 756 })).toEqual({
      usualKcal: 650,
      source: 'history',
      daysWithData: 14,
    });
  });

  it('ignores today, days outside the window and invalid values; a repeated date keeps its last value', () => {
    const days = [
      ...daysBack(28, () => 650),
      { date: today, activeKcal: 5000 },
      { date: addDays(today, -29), activeKcal: 5000 },
      { date: addDays(today, -3), activeKcal: Number.NaN },
      { date: addDays(today, -1), activeKcal: 1350 }, // replaces 650 on that date
    ];
    expect(usualActivityKcal({ days, today, fallbackKcal: 0 })).toEqual({
      usualKcal: 675, // (27 × 650 + 1350) / 28
      source: 'history',
      daysWithData: 28,
    });
  });
});

describe('activityBonus (BR-6, research 06 §5)', () => {
  it('constants: 50 %, at least 50, at most 500 kcal', () => {
    expect([ACTIVITY_BONUS_SHARE, ACTIVITY_BONUS_MIN_KCAL, ACTIVITY_BONUS_MAX_KCAL]).toEqual([0.5, 50, 500]);
  });

  it('manual logs, usual 110: run +300, cycle 20 km +190, cycle 60 km +500 (cap), weights 0', () => {
    const usualKcal = plannedUsualKcal(GYM_WEEK);
    const run = activityBonus({ activeKcal: net({ activity: 'run', durationMin: 60, distanceM: 10_000 }), usualKcal });
    expect(run).toEqual({ excessKcal: 599, rawKcal: 300, bonusKcal: 300, belowMin: false, capped: false, carbsG: 75 }); // AC-2
    expect(activityBonus({ activeKcal: net({ activity: 'cycle', durationMin: 67, distanceM: 20_000 }), usualKcal }).bonusKcal).toBe(190);
    expect(activityBonus({ activeKcal: net({ activity: 'cycle', durationMin: 180, distanceM: 60_000 }), usualKcal })).toMatchObject({
      rawKcal: 730,
      bonusKcal: 500,
      capped: true,
      carbsG: 125,
    }); // AC-4
    expect(activityBonus({ activeKcal: net({ activity: 'gym', durationMin: 60 }), usualKcal })).toEqual({
      excessKcal: 79,
      rawKcal: 40,
      bonusKcal: 0,
      belowMin: true,
      capped: false,
      carbsG: 0,
    }); // AC-3
    expect(activityBonus({ activeKcal: 0, usualKcal })).toMatchObject({ excessKcal: 0, bonusKcal: 0, belowMin: false });
  });

  it('watch days, usual 650: 520 / 700 / 1,330 / 1,120 / 2,050 → 0 / 0 / 340 / 240 / 500 (AC-5)', () => {
    const bonuses = [520, 700, 1330, 1120, 2050].map((activeKcal) => activityBonus({ activeKcal, usualKcal: 650 }).bonusKcal);
    expect(bonuses).toEqual([0, 0, 340, 240, 500]);
  });

  it('edges of the minimum and the cap', () => {
    expect(activityBonus({ activeKcal: 89, usualKcal: 0 })).toMatchObject({ rawKcal: 40, bonusKcal: 0, belowMin: true });
    expect(activityBonus({ activeKcal: 90, usualKcal: 0 })).toMatchObject({ rawKcal: 50, bonusKcal: 50, belowMin: false });
    expect(activityBonus({ activeKcal: 1000, usualKcal: 0 })).toMatchObject({ bonusKcal: 500, capped: false });
    expect(activityBonus({ activeKcal: 1010, usualKcal: 0 })).toMatchObject({ rawKcal: 510, bonusKcal: 500, capped: true });
  });

  it('off ⇒ 0 (the would-be bonus is still reported); bad input ⇒ 0 (AC-7)', () => {
    expect(activityBonus({ activeKcal: 709, usualKcal: 110, enabled: false })).toEqual({
      excessKcal: 599,
      rawKcal: 300,
      bonusKcal: 0,
      belowMin: false,
      capped: false,
      carbsG: 0,
    });
    expect(activityBonus({ activeKcal: Number.NaN, usualKcal: 110 }).bonusKcal).toBe(0);
  });
});

describe('dayActiveKcal (BR-4)', () => {
  const morningRun = { startMin: 6 * 60, endMin: 7 * 60, netKcal: 709 };
  const eveningGym = { startMin: 18 * 60, endMin: 19 * 60, netKcal: 189 };

  it('device: all-day active energy + manual sessions it did not record', () => {
    // the watch recorded the run (06:10–07:00): only the gym session is added
    expect(
      dayActiveKcal({
        deviceActiveKcal: 1330,
        manualSessions: [morningRun, eveningGym],
        deviceSessions: [{ startMin: 6 * 60 + 10, endMin: 7 * 60 }],
      }),
    ).toBe(1330 + 189);
    // back-to-back is not an overlap
    expect(
      dayActiveKcal({ deviceActiveKcal: 500, manualSessions: [eveningGym], deviceSessions: [{ startMin: 17 * 60, endMin: 18 * 60 }] }),
    ).toBe(689);
  });

  it('no device: sum of the manual net kcal', () => {
    expect(dayActiveKcal({ deviceActiveKcal: null, manualSessions: [morningRun, eveningGym], deviceSessions: [] })).toBe(898);
    expect(dayActiveKcal({ deviceActiveKcal: null, manualSessions: [], deviceSessions: [] })).toBe(0);
  });
});

describe('dayEnergy (BR-7, BR-8, PRG-05 BR-1)', () => {
  const runDay = { tdeeKcal: 2604, planTargetKcal: 1790, bonusKcal: 300 };

  it('run day, ate 1,950: E 2,904, target 2,090, deficit −954, plan −814, 140 deeper (AC-6)', () => {
    expect(dayEnergy({ ...runDay, intakeKcal: 1950, logged: true })).toEqual({
      expenditureKcal: 2904,
      targetKcal: 2090,
      deficitKcal: -954,
      planDeficitKcal: -814,
      vsPlanKcal: -140,
    });
  });

  it('eating the new target keeps the plan deficit', () => {
    expect(dayEnergy({ ...runDay, intakeKcal: 2090, logged: true })).toMatchObject({ deficitKcal: -814, vsPlanKcal: 0 });
  });

  it('nothing logged ⇒ no deficit; bonus off ⇒ plan target (AC-7)', () => {
    expect(dayEnergy({ ...runDay, intakeKcal: 0, logged: false })).toMatchObject({ deficitKcal: null, vsPlanKcal: null });
    expect(dayEnergy({ ...runDay, bonusKcal: 0, intakeKcal: 1790, logged: true })).toMatchObject({
      targetKcal: 1790,
      expenditureKcal: 2604,
      deficitKcal: -814,
    });
  });
});
