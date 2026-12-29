import { time } from '@aurafit/core';
import { createInstance } from 'i18next';

import { weightView, type WeightGoalInput } from '@/features/health/weightTrendView';
import en from '@/i18n/en/plan.json';
import vi from '@/i18n/vi/plan.json';

import { PACE_KEYS, paceNote, saysWhatHelps } from '../pace';

const TODAY = '2026-12-29';

/** Weigh-ins of every `step`-th day of the last `days` days; `kg(d)` = weight on day d, counted from the first. */
function weighIns(days: number, kg: (day: number) => number, step = 1) {
  return Array.from({ length: days }, (_, i) => i)
    .filter((i) => i % step === 0)
    .map((i) => ({ date: time.addDays(TODAY, i - (days - 1)), weightKg: kg(i) }));
}
const from70 = (perWeek: number) => (day: number) => 70 + (perWeek / 7) * day;
const goalOf = (over: Partial<WeightGoalInput> = {}): WeightGoalInput => ({
  targetKg: 66,
  targetDate: null,
  startDate: time.addDays(TODAY, -34),
  plannedKgPerWeek: -0.35,
  ...over,
});
const losing = (perWeek: number, goal: WeightGoalInput | null = goalOf(), days = 35) => weightView(weighIns(days, from70(perWeek)), TODAY, goal);

describe('paceNote: too little to say', () => {
  it('counts the mornings still missing', () => {
    expect(paceNote(weightView([], TODAY, goalOf()), 'lose_fat')).toEqual({ key: 'few', count: 3 });
    expect(paceNote(weightView(weighIns(2, from70(0)), TODAY, goalOf()), 'lose_fat')).toEqual({ key: 'few', count: 1 });
  });

  it('counts only the last two weeks once the weigh-ins stopped', () => {
    const old = [40, 38, 36, 34, 3].map((back) => ({ date: time.addDays(TODAY, -back), weightKg: 70 }));
    expect(paceNote(weightView(old, TODAY, goalOf()), 'lose_fat')).toEqual({ key: 'few', count: 2 });
  });

  it('waits for a week of weigh-ins instead of asking for more', () => {
    expect(paceNote(weightView(weighIns(5, from70(-0.4)), TODAY, goalOf()), 'lose_fat')).toEqual({ key: 'early' });
  });
});

describe('paceNote: losing with a target', () => {
  it('is on pace when every weigh-in is on the plan, although the trend runs behind the scale', () => {
    for (const days of [10, 21, 35, 60]) {
      const goal = goalOf({ startDate: time.addDays(TODAY, 1 - days) });
      expect({ days, ...paceNote(losing(-0.35, goal, days), 'lose_fat') }).toEqual({ days, key: 'onPlan' });
      // Not weighed every day: the same.
      const thin = weightView(weighIns(days, from70(-0.35), 3), TODAY, goal);
      expect({ days, ...paceNote(thin, 'lose_fat') }).toEqual({ days, key: 'onPlan' });
    }
  });

  it('says which side of the plan the weight is on', () => {
    expect(paceNote(losing(-0.42), 'lose_fat').key).toBe('onPlan');
    expect(paceNote(losing(-0.28), 'lose_fat').key).toBe('onPlanAbove');
  });

  it('stays calm about the fast first weeks: a little under the line is on pace (board P6, week 4)', () => {
    const goal = goalOf({ startDate: time.addDays(TODAY, -22), plannedKgPerWeek: -4 / 12 });
    const board = losing(-0.655, goal, 23);
    expect(board.trendKg).toBeCloseTo(68.7, 1);
    expect(paceNote(board, 'lose_fat')).toEqual({ key: 'onPlanBelow' });
    // Two weeks later the distance is real.
    const later = losing(-0.655, { ...goal, startDate: time.addDays(TODAY, -36) }, 37);
    expect(paceNote(later, 'lose_fat')).toEqual({ key: 'ahead' });
  });

  it('is behind or ahead from about a week off the plan', () => {
    expect(paceNote(losing(-0.2), 'lose_fat')).toEqual({ key: 'behind' });
    expect(paceNote(losing(-0.6), 'lose_fat')).toEqual({ key: 'ahead' });
  });

  it('follows the deadline when there is one, as the weight page does', () => {
    const late = losing(-0.35, goalOf({ targetDate: time.addDays(TODAY, 14) }));
    expect(late.insight.key).toBe('behind');
    expect(paceNote(late, 'lose_fat')).toEqual({ key: 'behind' });
  });

  it('warns above 1 % a week, unless that is the plan', () => {
    expect(paceNote(losing(-0.9), 'lose_fat')).toEqual({ key: 'tooFast' });
    expect(paceNote(losing(-0.9, goalOf({ plannedKgPerWeek: -0.9 })), 'lose_fat').key).toMatch(/^onPlan/);
    expect(paceNote(losing(-0.9, null), 'lose_fat')).toEqual({ key: 'tooFast' });
  });

  it('keeps the words of the weight page for the rest', () => {
    expect(paceNote(losing(0), 'lose_fat')).toEqual({ key: 'flat' });
    expect(paceNote(losing(0), 'recomp')).toEqual({ key: 'flatRecomp' });
    expect(['upWeek', 'upStreak']).toContain(paceNote(losing(0.4), 'lose_fat').key);
    expect(paceNote(losing(-0.9, goalOf({ targetKg: 67 })), 'lose_fat')).toEqual({ key: 'reached' });
    expect(paceNote(losing(-0.35, null), 'lose_fat')).toEqual({ key: 'steady' });
  });
});

describe('paceNote: gaining and keeping', () => {
  const gain = goalOf({ targetKg: 74, plannedKgPerWeek: 0.25 });

  it('turns the words around for a gain', () => {
    expect(paceNote(losing(0.25, gain), 'gain_muscle').key).toMatch(/^onPlan/);
    expect(paceNote(losing(0.12, gain), 'gain_muscle')).toEqual({ key: 'behindGain' });
    expect(paceNote(losing(0.6, gain), 'gain_muscle')).toEqual({ key: 'aheadGain' });
    expect(paceNote(losing(0, gain), 'gain_muscle')).toEqual({ key: 'flatGain' });
    expect(paceNote(losing(-0.3, gain), 'gain_muscle')).toEqual({ key: 'awayDown' });
  });

  it('knows without a target weight that going up is right for a gain', () => {
    expect(paceNote(losing(0.25, null), 'gain_muscle')).toEqual({ key: 'steady' });
    expect(paceNote(losing(-0.3, null), 'gain_muscle')).toEqual({ key: 'awayDown' });
    expect(paceNote(losing(0, null), 'gain_muscle')).toEqual({ key: 'flatGain' });
  });

  it('only looks at the direction when the weight should stay', () => {
    expect(paceNote(losing(0, null), 'maintain')).toEqual({ key: 'keepFlat' });
    expect(paceNote(losing(0.2, null), 'maintain')).toEqual({ key: 'keepUp' });
    expect(paceNote(losing(-0.2, null), 'maintain')).toEqual({ key: 'keepDown' });
  });
});

describe('saysWhatHelps', () => {
  it('does not ask to wait while a change of the target is proposed below', () => {
    expect([saysWhatHelps('flat', true), saysWhatHelps('upWeek', true), saysWhatHelps('keepUp', true)]).toEqual([false, false, false]);
    expect(saysWhatHelps('flat', false)).toBe(true);
  });

  it('keeps what the weight does, and warnings', () => {
    for (const key of ['few', 'onPlan', 'ahead', 'tooFast', 'reached'] as const) expect(saysWhatHelps(key, true)).toBe(true);
  });
});

describe('the sentences', () => {
  it('exist for every case in both languages, without a weight in them', () => {
    for (const lng of ['vi', 'en'] as const) {
      const i18n = createInstance();
      void i18n.init({ lng, ns: ['plan'], resources: { vi: { plan: vi }, en: { plan: en } }, interpolation: { escapeValue: false } });
      const t = i18n.getFixedT(lng, 'plan');
      for (const key of PACE_KEYS) {
        const text = `${t(`tab.pace.${key}.title`)} ${t(`tab.pace.${key}.text`, { count: 2 })}`;
        expect(text).not.toMatch(/tab\.|\{\{|—|kg/);
        expect(text).toMatch(/\. .+\.$/);
      }
      expect(t('tab.pace.few.text', { count: 2 })).toMatch(/2/);
      // Next to a card that counts the weigh-ins itself.
      expect(t('tab.pace.few.some')).not.toMatch(/tab\.|\d|\{\{/);
    }
  });
});
