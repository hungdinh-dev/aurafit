import { speedMet } from '../health/cardio';
import {
  MOVE_STEP_GOAL,
  dailyMoveTarget,
  moveBudgetKcal,
  stepsNetKcal,
  strideM,
  walkNetKcalPerMin,
  type MoveTargetInput,
} from './moveTarget';

// Male, 170 cm, 72 kg, BMR 1,688 (the plan's explanation), moderate 1.55.
const BASE: MoveTargetInput = {
  bmrKcal: 1688,
  activityFactor: 1.55,
  weightKg: 72,
  heightCm: 170,
  trainingDay: true,
  done: { activeKcal: 0, steps: null, stepsInActive: false },
};

describe('speedMet with incline (ACSM)', () => {
  it('walking 5 km/h: level 3.38 MET, 10 % 7.67 MET', () => {
    expect(speedMet('walk', 5)).toBeCloseTo(3.381, 3);
    expect(speedMet('walk', 5, 0)).toBeCloseTo(3.381, 3);
    expect(speedMet('walk', 5, 10)).toBeCloseTo(7.667, 3);
  });
  it('running 10 km/h at 5 %: 0.2·v + 0.9·v·0.05 + 3.5', () => {
    const v = 10000 / 60;
    expect(speedMet('run', 10, 5)).toBeCloseTo((0.2 * v + 0.9 * v * 0.05 + 3.5) / 3.5, 6);
  });
  it('downhill counts as level, above 25 % is capped', () => {
    expect(speedMet('walk', 5, -5)).toBeCloseTo(speedMet('walk', 5)!, 6);
    expect(speedMet('walk', 5, 40)).toBeCloseTo(speedMet('walk', 5, 25)!, 6);
  });
  it('incline does not change cycling', () => {
    expect(speedMet('cycle', 20, 10)).toBe(speedMet('cycle', 20));
  });
});

describe('building blocks', () => {
  it('budget = (factor − 1.1) × BMR, rounded to 10', () => {
    expect(moveBudgetKcal(1688, 1.55)).toBe(760);
    expect(moveBudgetKcal(1688, 1.725)).toBe(1060);
    expect(moveBudgetKcal(1688, 1.2)).toBe(170);
    expect(moveBudgetKcal(0, 1.55)).toBe(0);
  });
  it('stride from height, 0.7 m without one', () => {
    expect(strideM(170)).toBeCloseTo(0.7055, 4);
    expect(strideM(null)).toBe(0.7);
  });
  it('8,000 steps ≈ 203 kcal at 72 kg / 170 cm', () => {
    expect(stepsNetKcal({ steps: 8000, weightKg: 72, heightCm: 170 })).toBe(203);
    expect(stepsNetKcal({ steps: 0, weightKg: 72 })).toBe(0);
  });
  it('walk kcal/min: MET × kg ÷ 60 − BMR ÷ 1440', () => {
    expect(walkNetKcalPerMin({ speedKmh: 5, inclinePct: 10, weightKg: 72, bmrKcal: 1688 })).toBeCloseTo(8.028, 2);
    expect(walkNetKcalPerMin({ speedKmh: 5, inclinePct: 0, weightKg: 72, bmrKcal: 1688 })).toBeCloseTo(2.885, 2);
    expect(walkNetKcalPerMin({ speedKmh: 9, inclinePct: 0, weightKg: 72, bmrKcal: 1688 })).toBeNull();
  });
});

describe('dailyMoveTarget', () => {
  it('training day: gym 182 + 8,000 steps 203, a 50-minute 10 % walk makes up 760', () => {
    const m = dailyMoveTarget(BASE)!;
    expect(m.targetKcal).toBe(760);
    expect(m.plan.gym).toEqual({ minutes: 60, kcal: 182 });
    expect(m.plan.steps).toEqual({ steps: MOVE_STEP_GOAL, kcal: 203 });
    expect(m.plan.walk).toMatchObject({ speedKmh: 5, inclinePct: 10, minutes: 50, kcal: 401, kcalPerMin: 8, levelMinutes: 130 });
    expect(m.long).toBe(false);
    expect(m).toMatchObject({ doneKcal: 0, leftKcal: 760, progress: 0, walkMinutesLeft: 95 });
  });

  it('rest day: no gym, a longer walk, flagged as long', () => {
    const m = dailyMoveTarget({ ...BASE, trainingDay: false })!;
    expect(m.plan.gym).toBeNull();
    expect(m.plan.walk.minutes).toBe(70);
    expect(m.long).toBe(true);
  });

  it('done adds the steps when no device number holds them', () => {
    const m = dailyMoveTarget({ ...BASE, done: { activeKcal: 182, steps: 4000, stepsInActive: false } })!;
    expect(m.stepsDoneKcal).toBe(102);
    expect(m.doneKcal).toBe(284);
    expect(m.leftKcal).toBe(476);
    expect(m.walkMinutesLeft).toBe(60);
  });

  it('device all-day energy already holds the steps', () => {
    const m = dailyMoveTarget({ ...BASE, done: { activeKcal: 500, steps: 9000, stepsInActive: true } })!;
    expect(m.stepsDoneKcal).toBe(0);
    expect(m.doneKcal).toBe(500);
    expect(m.leftKcal).toBe(260);
  });

  it('target reached: nothing left, progress capped at 1', () => {
    const m = dailyMoveTarget({ ...BASE, done: { activeKcal: 900, steps: null, stepsInActive: false } })!;
    expect(m.leftKcal).toBe(0);
    expect(m.progress).toBe(1);
    expect(m.walkMinutesLeft).toBe(0);
    expect(m.levelMinutesLeft).toBe(0);
  });

  it('a steeper, faster walk needs fewer minutes; low factor needs no walk', () => {
    const steep = dailyMoveTarget({ ...BASE, walk: { speedKmh: 5.5, inclinePct: 12 } })!;
    expect(steep.plan.walk.minutes).toBeLessThan(50);
    const light = dailyMoveTarget({ ...BASE, activityFactor: 1.375 })!;
    expect(light.targetKcal).toBe(460);
    // 460 − 182 − 203 = 75 kcal → 9.3 min → 10.
    expect(light.plan.walk.minutes).toBe(10);
    const sedentary = dailyMoveTarget({ ...BASE, activityFactor: 1.2 })!;
    expect(sedentary.plan.walk.minutes).toBe(0);
    expect(sedentary.plan.walk.kcal).toBe(0);
  });

  it('null without body data or with a speed outside the walking equation', () => {
    expect(dailyMoveTarget({ ...BASE, bmrKcal: 0 })).toBeNull();
    expect(dailyMoveTarget({ ...BASE, weightKg: Number.NaN })).toBeNull();
    expect(dailyMoveTarget({ ...BASE, walk: { speedKmh: 9, inclinePct: 0 } })).toBeNull();
  });
});
