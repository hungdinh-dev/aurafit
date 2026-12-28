import { exercisePoints } from './report';
import { exerciseTrend, trendMetrics, trendWindow } from './trend';
import type { SetLog } from './types';

const TZ = 'Asia/Ho_Chi_Minh';
const set = (day: string, loadKg: number | null, reps: number | null, extra: Partial<SetLog> = {}): SetLog => ({
  exerciseSlug: 'lat_pulldown',
  sessionId: day,
  loadKg,
  reps,
  completedAt: `${day}T11:00:00Z`,
  ...extra,
});
const SETS = [
  set('2026-11-30', 50, 10),
  set('2026-12-03', 55, 8),
  set('2026-12-05', 55, 6),
  set('2026-12-16', 45, 15),
  set('2026-12-26', 55, 15),
  set('2026-12-26', 60, 7),
];
const points = exercisePoints(SETS, 'lat_pulldown', TZ);
const TODAY = '2026-12-28';
const line = (kind: 'day' | 'week' | 'month', metric: 'load' | 'one_rm' | 'tonnage') =>
  exerciseTrend(points, kind, metric, trendWindow(kind, TODAY)).map((p) => [p.date, p.value]);

describe('trendWindow', () => {
  it('covers 3 months of days, 26 weeks and 12 calendar months', () => {
    expect(trendWindow('day', TODAY)).toEqual({ from: '2026-09-28', to: TODAY });
    expect(trendWindow('week', TODAY)).toEqual({ from: '2026-07-06', to: TODAY });
    expect(trendWindow('month', TODAY)).toEqual({ from: '2026-01-01', to: TODAY });
  });
});

describe('exerciseTrend', () => {
  it('has one point per training day', () => {
    expect(line('day', 'load')).toEqual([
      ['2026-11-30', 50],
      ['2026-12-03', 55],
      ['2026-12-05', 55],
      ['2026-12-16', 45],
      ['2026-12-26', 60],
    ]);
  });

  it('takes the best of a week or month and the latest day it was reached', () => {
    expect(line('week', 'load')).toEqual([
      ['2026-11-30', 55],
      ['2026-12-14', 45],
      ['2026-12-21', 60],
    ]);
    const week = exerciseTrend(points, 'week', 'load', trendWindow('week', TODAY))[0]!;
    expect(week).toMatchObject({ bestOn: '2026-12-05', days: 3, sets: 3, period: { end: '2026-12-06' } });
    expect(line('month', 'load')).toEqual([
      ['2026-11-01', 50],
      ['2026-12-01', 60],
    ]);
  });

  it('adds volume up', () => {
    expect(line('month', 'tonnage')).toEqual([
      ['2026-11-01', 500],
      ['2026-12-01', 440 + 330 + 675 + 825 + 420],
    ]);
    expect(exerciseTrend(points, 'month', 'tonnage', trendWindow('month', TODAY))[1]!.bestOn).toBeNull();
  });

  it('leaves out days without a value and days outside the window', () => {
    // 45 × 15 has no 1RM estimate (more than 10 reps).
    expect(line('day', 'one_rm').map(([d]) => d)).not.toContain('2026-12-16');
    expect(exerciseTrend(points, 'day', 'load', { from: '2026-12-10', to: '2026-12-20' })).toHaveLength(1);
  });
});

describe('trendMetrics', () => {
  it('leads with the load of a loaded move, 1RM listed even without an estimate', () => {
    expect(trendMetrics(points, 'lat_pulldown')).toEqual(['load', 'one_rm', 'tonnage']);
    const light = exercisePoints([set('2026-12-26', 10, 21)], 'lat_pulldown', TZ);
    expect(trendMetrics(light, 'lat_pulldown')).toEqual(['load', 'one_rm', 'tonnage']);
  });

  it('uses reps for bodyweight and adds them when only some days had load', () => {
    const body = exercisePoints([set('2026-12-12', null, 20)], 'lat_pulldown', TZ);
    expect(trendMetrics(body, 'lat_pulldown')).toEqual(['reps']);
    const mixed = exercisePoints([set('2026-12-12', null, 8), set('2026-12-14', null, 6, { addedLoadKg: 10 })], 'lat_pulldown', TZ);
    expect(trendMetrics(mixed, 'lat_pulldown')).toEqual(['load', 'one_rm', 'reps', 'tonnage']);
  });

  it('uses hold time for timed moves', () => {
    const hold = (load: number | null) => exercisePoints([set('2026-12-12', load, null, { exerciseSlug: 'plank', durationSec: 60 })], 'plank', TZ);
    expect(trendMetrics(hold(null), 'plank')).toEqual(['time']);
    expect(trendMetrics(hold(10), 'plank')).toEqual(['load', 'time']);
  });
});
