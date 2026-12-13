import { workout, type health } from '@aurafit/core';

import { WINDOW_DAYS, type GymSession } from '../train/stats';
import {
  GROUP_WEEKLY_RANGE,
  MUSCLE_GROUPS,
  MUSCLE_GROUP_OF,
  activeDayIndexes,
  buildVolume30,
  metricParts,
  metricTotal,
  muscleGroupOf,
  stepActive,
} from '../train/volume';

const TZ = 'Asia/Ho_Chi_Minh';
const TODAY = '2026-12-13'; // Sunday
const BODY = { weightKg: 74, bmrKcal: 1680 };

const at = (date: string, hh = 10) => `${date}T${String(hh).padStart(2, '0')}:00:00+07:00`;
function set(date: string, slug: string, extra: Partial<workout.SetLog> = {}): workout.SetLog {
  return { exerciseSlug: slug, sessionId: `s-${date}`, loadKg: 50, reps: 8, completedAt: at(date), ...extra };
}
const gym = (date: string, durationMin = 60): GymSession => ({ id: `s-${date}`, date, durationMin });
const ride = (localDate: string): health.CardioSession => ({ localDate, activity: 'cycle', durationMin: 35, distanceM: 10_000 });

describe('muscle groups', () => {
  it('maps every catalog muscle to one of six groups', () => {
    expect(Object.keys(MUSCLE_GROUP_OF)).toHaveLength(workout.MUSCLE_CODES.length);
    for (const m of workout.MUSCLE_CODES) expect(MUSCLE_GROUPS).toContain(MUSCLE_GROUP_OF[m]);
  });

  it('uses the primary muscle of the exercise', () => {
    expect(muscleGroupOf('barbell_bench_press')).toBe('chest');
    expect(muscleGroupOf('barbell_back_squat')).toBe('legs');
    expect(muscleGroupOf('lat_pulldown')).toBe('back');
    expect(muscleGroupOf('overhead_press')).toBe('shoulders');
    expect(muscleGroupOf('dumbbell_curl')).toBe('arms');
    expect(muscleGroupOf('plank')).toBe('core');
    expect(muscleGroupOf('my_custom_move')).toBeNull();
  });
});

describe('buildVolume30', () => {
  // Window 2026-11-14 … 2026-12-13; previous 2026-10-15 … 2026-11-13.
  const sets = [
    // Mon 7/12: 3 bench + 1 warm-up + 2 curls (left/right pair counts once) + 1 custom.
    set('2026-12-07', 'barbell_bench_press', { isWarmup: true }),
    set('2026-12-07', 'barbell_bench_press'),
    set('2026-12-07', 'barbell_bench_press'),
    set('2026-12-07', 'barbell_bench_press'),
    set('2026-12-07', 'dumbbell_curl', { side: 'left' }),
    set('2026-12-07', 'dumbbell_curl', { side: 'right' }),
    set('2026-12-07', 'my_custom_move'),
    // Wed 9/12: 4 squats.
    ...Array.from({ length: 4 }, () => set('2026-12-09', 'barbell_back_squat')),
    // Previous window: 2 sets.
    set('2026-11-02', 'barbell_back_squat'),
    set('2026-11-02', 'barbell_back_squat'),
  ];
  const gymSessions = [gym('2026-12-07', 60), gym('2026-12-09', 50), gym('2026-11-02', 40)];
  const cardio = [ride('2026-12-12'), ride('2026-12-09')];
  const scheduled = new Set(['2026-12-04', '2026-12-07', '2026-12-09', '2026-12-14']);
  const v = buildVolume30({ today: TODAY, timeZone: TZ, sets, gymSessions, cardio, body: BODY, scheduled });
  const day = (date: string) => v.days.find((d) => d.date === date)!;

  it('has one point per day of the window, ending today', () => {
    expect(v.days).toHaveLength(WINDOW_DAYS);
    expect(v.from).toBe('2026-11-14');
    expect(v.prevFrom).toBe('2026-10-15');
    expect(v.prevTo).toBe('2026-11-13');
    expect(v.days.at(-1)).toMatchObject({ date: TODAY, isToday: true, kind: 'today' });
  });

  it('counts working sets, distinct exercises and minutes per day', () => {
    expect(day('2026-12-07')).toMatchObject({
      kind: 'gym',
      workingSets: 5, // 3 bench + 1 curl pair + 1 custom
      exercises: 3,
      gymMinutes: 60,
      cardioMinutes: 0,
      groups: ['chest', 'arms'],
    });
    expect(day('2026-12-09')).toMatchObject({ kind: 'gym', gym: true, cardio: true, workingSets: 4, gymMinutes: 50, cardioMinutes: 35 });
    expect(day('2026-12-12')).toMatchObject({ kind: 'cardio', workingSets: 0, cardioMinutes: 35, cardioActivities: ['cycle'], cardioDistanceM: 10_000 });
    expect(day('2026-12-04')).toMatchObject({ kind: 'missed', missed: true });
    expect(day('2026-12-05')).toMatchObject({ kind: 'rest' });
  });

  it('estimates kcal: weights 3.5 MET, cardio by speed', () => {
    const d = day('2026-12-07');
    expect(d.gymKcal).toBe(189);
    expect(day('2026-12-12').cardioKcal).toBeGreaterThan(0);
    expect(metricParts(day('2026-12-09'), 'kcal').cardio).toBe(day('2026-12-12').cardioKcal);
    expect(metricParts(day('2026-12-09'), 'sets')).toEqual({ gym: 4, cardio: 0 });
  });

  it('totals the window and compares with the previous 30 days', () => {
    expect(v.current).toMatchObject({ workingSets: 9, exercises: 4, gymMinutes: 110, cardioMinutes: 70, minutes: 180, gymDays: 2, cardioSessions: 2, sessions: 4 });
    expect(v.previous).toMatchObject({ workingSets: 2, exercises: 1, gymMinutes: 40, gymDays: 1, sessions: 1 });
    expect(v.change.sets).toBe(350);
    expect(v.change.minutes).toBe(350);
    expect(metricTotal(v.current, 'kcal')).toBe((v.current.gymKcal ?? 0) + (v.current.cardioKcal ?? 0));
    expect(v.missed).toBe(1);
  });

  it('averages per session: weights days for sets, every session for minutes', () => {
    expect(v.perSession.sets).toMatchObject({ avg: 4.5, max: 5, min: 4 });
    expect(v.perSession.exercises).toMatchObject({ avg: 2, max: 3, min: 1 });
    expect(v.perSession.minutes).toMatchObject({ avg: 45, gymAvg: 55, cardioAvg: 35, max: 85, min: 35 });
  });

  it('counts weekly sets per group against 10–20 (catalog exercises only)', () => {
    expect(v.groupedSets).toBe(8);
    expect(v.groups).toHaveLength(6);
    expect(v.groups[0]).toMatchObject({ group: 'legs', sets: 4, perWeek: 0.9, zone: 'below' });
    expect(v.groups[1]).toMatchObject({ group: 'chest', sets: 3 });
    expect(v.groups.at(-1)?.sets).toBe(0);
    const heavy = buildVolume30({
      today: TODAY,
      timeZone: TZ,
      sets: Array.from({ length: 60 }, (_, i) => set(i % 2 ? '2026-12-01' : '2026-12-03', 'barbell_bench_press')),
      gymSessions: [],
      cardio: [],
      body: BODY,
    });
    expect(heavy.groups[0]).toMatchObject({ group: 'chest', sets: 60, perWeek: 14, zone: 'in' });
    expect(GROUP_WEEKLY_RANGE).toEqual({ min: 10, max: 20 });
  });

  it('leaves kcal unknown without BMR', () => {
    const noBody = buildVolume30({ today: TODAY, timeZone: TZ, sets, gymSessions, cardio, body: { weightKg: null, bmrKcal: null } });
    expect(noBody.current.kcal).toBeNull();
    expect(noBody.perSession.kcal.avg).toBeNull();
    expect(noBody.days.find((d) => d.date === '2026-12-07')?.gymKcal).toBeNull();
  });

  it('steps between days that have a session', () => {
    const idx = activeDayIndexes(v.days);
    expect(idx.map((i) => v.days[i]!.date)).toEqual(['2026-12-07', '2026-12-09', '2026-12-12']);
    const last = WINDOW_DAYS - 1;
    expect(v.days[stepActive(v.days, last, -1)]!.date).toBe('2026-12-12');
    expect(v.days[stepActive(v.days, idx[1]!, -1)]!.date).toBe('2026-12-07');
    expect(stepActive(v.days, idx[0]!, -1)).toBe(idx[0]);
    expect(stepActive(v.days, last, 1)).toBe(last);
  });
});
