import { health } from '@aurafit/core';

import type { DayEnergyRow, EnergyBody, EnergySession } from '../energyRows';
import { HOW_SCENES, howExamples, sessionImpact } from '../impact';

// HLT-08 persona: 74 kg, BMR 1,680, factor 1.55, plan 1,790, TDEE 2,604, usual 110 (weights 4 × 60 min).
const BODY: EnergyBody = { weightKg: 74, bmrKcal: 1680, age: 28, restHr: 62, hrMax: null, activityFactor: 1.55 };

const row = (over: Partial<DayEnergyRow> = {}): DayEnergyRow => ({
  day: '2026-12-12',
  tdeeKcal: 2604,
  planTargetKcal: 1790,
  activeKcal: 0,
  device: false,
  usual: { usualKcal: 110, source: 'fallback', daysWithData: 0 },
  bonus: { excessKcal: 0, rawKcal: 0, bonusKcal: 0, belowMin: false, capped: false, carbsG: 0 },
  intakeKcal: 0,
  logged: false,
  energy: null,
  ...over,
});

const device = (over: Partial<EnergySession> = {}): EnergySession => ({
  id: 'd',
  source: 'device',
  activity: 'run',
  startMin: 1080,
  endMin: 1140,
  netKcal: 650,
  lowKcal: 460,
  highKcal: 850,
  method: 'device',
  ...over,
});

describe('sessionImpact (FR-4)', () => {
  it('AC-2: logging the 10 km run ⇒ +300, target 2,090, carbs +75 g', () => {
    const r = sessionImpact({ row: row(), daySessions: [], session: { startMin: 1080, endMin: 1140, netKcal: 709 }, enabled: true });
    expect(r.activeKcal).toBe(709);
    expect(r.bonus).toMatchObject({ bonusKcal: 300, carbsG: 75 });
    expect(r.targetKcal).toBe(2090);
    expect(r.planTargetKcal).toBe(1790);
  });

  it('AC-3: 60 min of weights ⇒ no bonus (79 over ⇒ 40 < 50), target stays 1,790', () => {
    const r = sessionImpact({ row: row(), daySessions: [], session: { startMin: 420, endMin: 480, netKcal: 189 }, enabled: true });
    expect(r.bonus).toMatchObject({ excessKcal: 79, bonusKcal: 0, belowMin: true });
    expect(r.targetKcal).toBe(1790);
  });

  it('a second session adds to what the day already has', () => {
    const r = sessionImpact({ row: row({ activeKcal: 189 }), daySessions: [], session: { startMin: 1080, endMin: 1140, netKcal: 709 }, enabled: true });
    expect(r.activeKcal).toBe(898);
    expect(r.bonus.bonusKcal).toBe(390);
  });

  it('a session the watch already recorded (overlap) does not add again', () => {
    const r = sessionImpact({
      row: row({ activeKcal: 1330, usual: { usualKcal: 650, source: 'history', daysWithData: 20 } }),
      daySessions: [device()],
      session: { startMin: 1100, endMin: 1160, netKcal: 709 },
      enabled: true,
    });
    expect(r.activeKcal).toBe(1330);
    expect(r.bonus.bonusKcal).toBe(340);
  });

  it('AC-7: setting off ⇒ no bonus, plan target', () => {
    const r = sessionImpact({ row: row(), daySessions: [], session: { startMin: 1080, endMin: 1140, netKcal: 709 }, enabled: false });
    expect(r.bonus.bonusKcal).toBe(0);
    expect(r.targetKcal).toBe(1790);
  });

  it('no plan ⇒ no target', () => {
    const r = sessionImpact({ row: row({ planTargetKcal: null, tdeeKcal: null }), daySessions: [], session: null, enabled: true });
    expect(r.targetKcal).toBeNull();
  });
});

describe('howExamples (FR-6, research 06 §5)', () => {
  const base = { body: BODY, manualUsualKcal: 110, deviceUsualKcal: 756, planTargetKcal: 1790, tdeeKcal: 2604, enabled: true };

  it('without a watch: 0 / 189 / 709 / 484 / 1,566 ⇒ +0 / 0 / 300 / 190 / 500', () => {
    const list = howExamples({ ...base, source: 'manual' });
    expect(list.map((x) => x.scene)).toEqual([...HOW_SCENES]);
    expect(list.map((x) => x.activeKcal)).toEqual([0, 189, 709, 484, 1566]);
    expect(list.map((x) => x.bonus.bonusKcal)).toEqual([0, 0, 300, 190, 500]);
    expect(list.map((x) => x.targetKcal)).toEqual([1790, 1790, 2090, 1980, 2290]);
    expect(list[2]!.session?.method).toBe('speed');
  });

  it('run day comparison: fixed −1,114 · all back −335 · AuraFit −814 (the plan)', () => {
    const run = howExamples({ ...base, source: 'manual' })[2]!;
    expect(run.compare?.fixed.deficitKcal).toBe(-1114);
    expect(run.compare?.all.deficitKcal).toBe(-335);
    expect(run.compare?.ours.deficitKcal).toBe(-814);
    expect(run.compare?.ours.expenditureKcal).toBe(2904);
  });

  it('AC-6 / BR-8: eating the new target keeps the plan deficit (2,090 − 2,904 = −814)', () => {
    const run = howExamples({ ...base, source: 'manual' })[2]!;
    expect(run.onPlan).toMatchObject({ targetKcal: 2090, expenditureKcal: 2904, deficitKcal: -814, planDeficitKcal: -814 });
  });

  it('with a watch the example day compares like with like', () => {
    const list = howExamples({ ...base, source: 'watch' });
    expect(list[0]!.activeKcal).toBe(646);
    expect(list.map((x) => x.bonus.bonusKcal)).toEqual([0, 0, 300, 190, 500]);
  });

  it('setting off: no bonus in the target, the comparison still shows the method', () => {
    const run = howExamples({ ...base, source: 'manual', enabled: false })[2]!;
    expect(run.bonus.bonusKcal).toBe(0);
    expect(run.bonusOn.bonusKcal).toBe(300);
    expect(run.targetKcal).toBe(1790);
  });

  it('no body ⇒ no examples', () => {
    expect(howExamples({ ...base, source: 'manual', body: { ...BODY, bmrKcal: null } })).toEqual([]);
  });

  it('sessions use the core estimate (gross 779 for the run)', () => {
    const run = howExamples({ ...base, source: 'manual' })[2]!;
    expect(run.session).toEqual(health.sessionEnergy({ activity: 'run', durationMin: 60, distanceM: 10_000, weightKg: 74, bmrKcal: 1680, gymLevel: 'light' }));
    expect(run.session?.grossKcal).toBe(779);
  });
});
