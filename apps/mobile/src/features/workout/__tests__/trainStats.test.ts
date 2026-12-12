import { health, time, workout } from '@aurafit/core';

import {
  WINDOW_DAYS,
  buildTrainStats,
  calendarGrid,
  gymSessionKcal,
  gymSessionsFromRows,
  gymSessionsFromSets,
  pctChange,
  plannedUsualFallback,
  scheduleWeekdays,
  scheduledGymDates,
  weightStats,
  type GymSession,
  type ScheduleProgram,
} from '../train/stats';

const TZ = 'Asia/Ho_Chi_Minh';
const TODAY = '2026-12-12'; // Saturday
const BODY = { weightKg: 74, bmrKcal: 1680 }; // HLT-08 example user

const at = (date: string, hh = 10, mm = 0) => `${date}T${String(hh).padStart(2, '0')}:${String(mm).padStart(2, '0')}:00+07:00`;

function set(date: string, slug: string, loadKg: number | null, reps: number, extra: Partial<workout.SetLog> = {}): workout.SetLog {
  return { exerciseSlug: slug, sessionId: `s-${date}`, loadKg, reps, completedAt: at(date), ...extra };
}

const gym = (date: string, durationMin = 60): GymSession => ({ id: `s-${date}`, date, durationMin });

const run10k = (localDate: string): health.CardioSession => ({ localDate, activity: 'run', durationMin: 60, distanceM: 10_000 });

describe('pctChange', () => {
  it('compares with the previous window and hides without data (BR-4)', () => {
    expect(pctChange(17, 14)).toBe(21);
    expect(pctChange(10, 0)).toBeNull();
    expect(pctChange(10, null)).toBeNull();
    expect(pctChange(null, 5)).toBeNull();
    expect(pctChange(9, 10)).toBe(-10);
  });
});

describe('session energy (HLT-08)', () => {
  it('a 60-minute weights session is 189 net kcal for the example user (AC-3)', () => {
    expect(gymSessionKcal(60, BODY)).toBe(189);
    expect(gymSessionKcal(60, { weightKg: null, bmrKcal: 1680 })).toBeNull();
    expect(gymSessionKcal(0, BODY)).toBeNull();
  });

  it('plans the usual day from the program: 4 × 60 min ⇒ 110 kcal (research 06 §5)', () => {
    expect(plannedUsualFallback(4, BODY)).toBe(110);
    expect(plannedUsualFallback(null, BODY)).toBeNull();
    expect(plannedUsualFallback(4, { weightKg: 74, bmrKcal: null })).toBeNull();
  });
});

describe('buildTrainStats', () => {
  // 30-day window: 2026-11-13 … 2026-12-12. Previous: 2026-10-14 … 2026-11-12.
  const gymDays = ['2026-11-16', '2026-11-17', '2026-11-19', '2026-11-21', '2026-12-08', '2026-12-10'];
  const sets = [
    ...gymDays.flatMap((d) => [
      set(d, 'barbell_back_squat', 40, 10, { isWarmup: true }),
      set(d, 'barbell_back_squat', 80, 8),
      set(d, 'barbell_back_squat', 80, 8),
      set(d, 'barbell_bench_press', 60, 8, { side: 'both' }),
    ]),
    set('2026-12-10', 'barbell_back_squat', 90, 5),
    // Left/right pair counts once (logged on the left row).
    set('2026-12-10', 'dumbbell_curl', 12, 10, { side: 'left' }),
    set('2026-12-10', 'dumbbell_curl', 12, 10, { side: 'right' }),
    // Previous window.
    set('2026-11-02', 'barbell_back_squat', 85, 5),
    set('2026-11-02', 'barbell_bench_press', 55, 8),
  ];
  const sessions = [...gymDays.map((d) => gym(d)), gym('2026-11-02', 50)];
  const cardio = [run10k('2026-11-15'), run10k('2026-12-05'), run10k('2026-11-01')];

  const stats = buildTrainStats({ today: TODAY, timeZone: TZ, sets, gymSessions: sessions, cardio, body: BODY });

  it('covers the 30 days ending today', () => {
    expect(stats.from).toBe('2026-11-13');
    expect(stats.days).toHaveLength(WINDOW_DAYS);
    expect(stats.days.at(-1)).toMatchObject({ date: TODAY, isToday: true });
  });

  it('counts distinct training days, sessions and working sets only (BR-1)', () => {
    expect(stats.current.trainingDays).toBe(8); // 6 weights + 2 cardio days
    expect(stats.current.gymSessions).toBe(6);
    expect(stats.current.cardioSessions).toBe(2);
    // 3 working sets × 6 days + 90 × 5 + one curl pair.
    expect(stats.current.workingSets).toBe(6 * 3 + 2);
    const tonnage = 6 * (80 * 8 * 2 + 60 * 8) + 90 * 5 + 12 * 10;
    expect(stats.current.tonnageKg).toBe(tonnage);
    expect(stats.current.gymMinutes).toBe(360);
    expect(stats.current.cardioMinutes).toBe(120);
  });

  it('sums net kcal: weights 189 each, a 10 km run 709 (HLT-08 AC-1, AC-3)', () => {
    expect(stats.current.kcal).toBe(6 * 189 + 2 * 709);
    expect(stats.energy.gym).toEqual({ count: 6, kcal: 6 * 189 });
    expect(stats.energy.cardio[0]).toMatchObject({ activity: 'run', count: 2, kcal: 1418, method: 'speed' });
    expect(stats.energy.methods).toEqual({ device: 0, speed: 2, hr: 0, table: 6 });
  });

  it('compares with the previous 30 days', () => {
    expect(stats.previous.trainingDays).toBe(2);
    expect(stats.previous.workingSets).toBe(2);
    expect(stats.hasData).toBe(true);
  });

  it('finds the heaviest lift by Epley 1RM and its change (BR-2, AC-3)', () => {
    expect(stats.lifts.top).toMatchObject({ slug: 'barbell_back_squat', oneRmKg: 105, loadKg: 90, reps: 5, date: '2026-12-10' });
    expect(stats.lifts.top?.prevOneRmKg).toBeCloseTo(99.17, 1);
    expect(stats.lifts.top?.deltaKg).toBeCloseTo(5.8, 1);
    expect(stats.lifts.others.map((l) => l.slug)).toEqual(['barbell_bench_press', 'dumbbell_curl']);
    expect(stats.lifts.weekly).toHaveLength(8);
    expect(stats.lifts.weekly.at(-1)?.oneRmKg).toBe(105); // week of 7/12
    expect(stats.lifts.weekly.at(-2)?.oneRmKg).toBeNull();
    expect(stats.heaviest).toEqual({ slug: 'barbell_back_squat', loadKg: 90, reps: 5, date: '2026-12-10' });
  });

  it('builds Monday weeks ending with the current one', () => {
    expect(stats.weeks).toHaveLength(8);
    expect(stats.weeks.at(-1)).toMatchObject({ week: '2026-12-07', current: true, gymSessions: 2 });
    expect(stats.weeks.at(-2)).toMatchObject({ week: '2026-11-30', gymSessions: 0, trainingDays: 1 });
    expect(stats.thisWeek.days).toHaveLength(7);
    expect(stats.thisWeek.days[5]).toMatchObject({ date: TODAY, isToday: true, future: false });
    expect(stats.thisWeek.days[6]?.future).toBe(true);
    expect(stats.thisWeek.workingSets).toBe(stats.weeks.at(-1)?.workingSets);
  });

  it('reports the most and least trained muscle per week', () => {
    expect(stats.muscles.most?.perWeek).toBeGreaterThan(0);
    expect(stats.muscles.least).not.toBeNull();
    expect(stats.muscles.most!.perWeek).toBeGreaterThanOrEqual(stats.muscles.least!.perWeek);
  });

  it('shows "–" kcal without weight or BMR instead of a partial sum', () => {
    const noBody = buildTrainStats({ today: TODAY, timeZone: TZ, sets, gymSessions: sessions, cardio, body: { weightKg: null, bmrKcal: null } });
    expect(noBody.current.kcal).toBeNull();
    expect(noBody.days.every((d) => d.kcal === null && d.bonusKcal === null)).toBe(true);
    expect(noBody.bonus.known).toBe(false);
  });

  it('marks scheduled weights days without a session as missed (past days only)', () => {
    const scheduled = new Set(['2026-11-23', '2026-12-08', TODAY]);
    const s = buildTrainStats({ today: TODAY, timeZone: TZ, sets, gymSessions: sessions, cardio, body: BODY, scheduled });
    expect(s.missed).toEqual({ count: 1, last: '2026-11-23' });
    expect(s.days.find((d) => d.date === TODAY)?.missed).toBe(false);
  });
});

describe('activity bonus on the days (HLT-08 BR-5, BR-6)', () => {
  it('a 10 km run day gets +300 against a usual day of 110 kcal (AC-2)', () => {
    const s = buildTrainStats({
      today: TODAY,
      timeZone: TZ,
      sets: [],
      gymSessions: [gym('2026-12-08')],
      cardio: [run10k('2026-12-10')],
      body: BODY,
      usualFallbackKcal: 110,
    });
    const day = (d: string) => s.days.find((x) => x.date === d);
    expect(day('2026-12-10')).toMatchObject({ kcal: 709, bonusKcal: 300 });
    // 189 − 110 = 79 ⇒ 40 < 50 ⇒ no bonus (AC-3).
    expect(day('2026-12-08')).toMatchObject({ kcal: 189, bonusKcal: 0 });
    expect(s.bonus).toEqual({ known: true, days: 1, totalKcal: 300 });
  });

  it('is unknown without a fallback before 14 days of history', () => {
    const s = buildTrainStats({ today: TODAY, timeZone: TZ, sets: [], gymSessions: [gym('2026-12-08')], cardio: [], body: BODY });
    expect(s.days.every((d) => d.bonusKcal === null)).toBe(true);
    expect(s.bonus.known).toBe(false);
  });

  it('uses the 28-day history once 14 days have data', () => {
    // Weights every other day from 40 days back, then a long run today.
    const sessions: GymSession[] = [];
    for (let i = 40; i >= 1; i -= 2) sessions.push(gym(time.addDays(TODAY, -i)));
    const s = buildTrainStats({ today: TODAY, timeZone: TZ, sets: [], gymSessions: sessions, cardio: [run10k(TODAY)], body: BODY });
    // Usual = 14 sessions × 189 ÷ 28 days ≈ 95 ⇒ (709 − 95) × 50 % ≈ 310.
    expect(s.days.at(-1)?.bonusKcal).toBe(310);
  });
});

describe('gym session durations', () => {
  const sets = [
    { exerciseSlug: 'barbell_back_squat', sessionId: 'a', loadKg: 80, reps: 5, completedAt: at('2026-12-10', 10, 0) },
    { exerciseSlug: 'barbell_back_squat', sessionId: 'a', loadKg: 80, reps: 5, completedAt: at('2026-12-10', 10, 50) },
  ];

  it('uses end − start, else the span of the sets, clamped to 240 min', () => {
    const rows = [
      { id: 'a', localDate: '2026-12-10', startedAt: at('2026-12-10', 9, 55), endedAt: at('2026-12-10', 11, 0) },
      { id: 'a', localDate: '2026-12-10', startedAt: at('2026-12-10', 9, 55), endedAt: null },
      { id: 'a', localDate: '2026-12-10', startedAt: at('2026-12-10', 9, 55), endedAt: at('2026-12-11', 9, 0) },
      { id: 'b', localDate: '2026-12-10', startedAt: at('2026-12-10', 9, 0), endedAt: at('2026-12-11', 9, 0) },
      { id: 'c', localDate: '2026-12-10', startedAt: at('2026-12-10', 9, 0), endedAt: null },
    ];
    expect(gymSessionsFromRows(rows, sets, TZ).map((g) => g.durationMin)).toEqual([65, 50, 50, 240, 0]);
  });

  it('derives preview sessions from local sets', () => {
    expect(gymSessionsFromSets(sets, TZ)).toEqual([{ id: 'a', date: '2026-12-10', durationMin: 50 }]);
  });
});

describe('schedule', () => {
  const program: ScheduleProgram = {
    scheduleMode: 'weekday',
    startedOn: '2026-11-30',
    totalWeeks: 8,
    sessions: [
      { weekNo: 1, dayOfWeek: 1 },
      { weekNo: 1, dayOfWeek: 4 },
      { weekNo: 2, dayOfWeek: 2 },
    ],
  };

  it('lists scheduled weights days from the program start', () => {
    expect([...scheduledGymDates(program, '2026-11-25', TODAY)]).toEqual(['2026-11-30', '2026-12-03', '2026-12-08']);
    expect(scheduledGymDates({ ...program, scheduleMode: 'rotation' }, '2026-11-25', TODAY).size).toBe(0);
    expect(scheduledGymDates(null, '2026-11-25', TODAY).size).toBe(0);
  });

  it('gives the weekdays of the current program week', () => {
    expect(scheduleWeekdays(program, TODAY)).toEqual([2]);
    expect(scheduleWeekdays(program, '2026-12-01')).toEqual([1, 4]);
  });
});

describe('calendarGrid', () => {
  it('pads the window to whole Monday → Sunday weeks', () => {
    const stats = buildTrainStats({ today: TODAY, timeZone: TZ, sets: [], gymSessions: [gym('2026-12-01')], cardio: [], body: BODY });
    const grid = calendarGrid(stats.days, TODAY);
    expect(grid.length % 7).toBe(0);
    expect(grid[0]?.date).toBe('2026-11-09'); // Monday before 13/11
    expect(grid.at(-1)?.date).toBe('2026-12-13'); // Sunday after today
    expect(grid.filter((c) => c.state === 'in')).toHaveLength(WINDOW_DAYS);
    expect(grid.filter((c) => c.state === 'before').map((c) => c.day)).toEqual([9, 10, 11, 12]);
    expect(grid.at(-1)).toMatchObject({ state: 'future', stat: null, day: 13 });
    expect(grid.find((c) => c.date === '2026-12-01')?.stat?.gym).toBe(true);
  });
});

describe('weightStats', () => {
  it('returns the trend, its 30-day change and the gap to the goal', () => {
    const weighIns: health.WeighIn[] = [];
    for (let i = 40; i >= 0; i -= 2) weighIns.push({ date: time.addDays(TODAY, -i), weightKg: 75 - (40 - i) * 0.02 });
    const w = weightStats(weighIns, TODAY, 67)!;
    expect(w.points).toHaveLength(WINDOW_DAYS);
    expect(w.deltaKg).toBeLessThan(0);
    expect(w.weighInDays).toBe(15);
    expect(w.leftKg).toBeCloseTo(w.trendKg - 67, 1);
    expect(w.rateKgPerWeek).toBeLessThan(0);
  });

  it('has no change when the series starts inside the window, and null without weigh-ins', () => {
    const w = weightStats([{ date: '2026-12-01', weightKg: 70 }], TODAY, null)!;
    expect(w.deltaKg).toBeNull();
    expect(w.leftKg).toBeNull();
    expect(w.points[0]?.date).toBe('2026-12-01');
    expect(weightStats([], TODAY, 60)).toBeNull();
  });
});
