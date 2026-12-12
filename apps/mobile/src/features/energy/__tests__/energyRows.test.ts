import { health, time } from '@aurafit/core';

import {
  buildEnergyRows,
  cardioEnergySession,
  dayActivity,
  deviceActiveByDay,
  energyBodyFrom,
  groupSessions,
  gymDurationMin,
  gymEnergySession,
  parseSurveyTraining,
  plannedWeekSessions,
  targetOn,
  type EnergyBody,
  type EnergyRowsInput,
  type EnergySession,
  type TargetRowLite,
} from '../energyRows';

// HLT-08 persona (research 06 §5): man, 28, 172 cm, 74 kg, moderate ⇒ BMR 1,680, TDEE 2,604,
// "Cấp tốc" plan 1,790 kcal; weights 4 × 60 min a week; resting HR 62.
const TZ = 'Asia/Ho_Chi_Minh';
const TODAY = '2026-12-12';
const BODY: EnergyBody = { weightKg: 74, bmrKcal: 1680, age: 28, restHr: 62, hrMax: null, activityFactor: 1.55 };
const TARGETS: TargetRowLite[] = [{ effectiveFrom: '2026-11-01', createdAt: '2026-11-01T00:00:00Z', kcal: 1790, tdeeKcal: 2604 }];
const PLANNED_WEEK = plannedWeekSessions({ program: { daysPerWeek: 4, sessionMinutes: 60 }, survey: null, body: BODY });

/** 18:00 local on `day` as UTC ISO. */
const at = (day: string, min = 18 * 60) => time.zonedTimeToUtc(day, min, TZ).toISOString();

const cardio = (over: Partial<health.CardioSession> = {}): health.CardioSession => ({
  id: 'c1',
  localDate: TODAY,
  startAt: at(TODAY),
  durationMin: 60,
  activity: 'run',
  distanceM: 10_000,
  source: 'manual',
  ...over,
});

const session = (over: Partial<EnergySession> = {}): EnergySession => ({
  id: 's',
  source: 'cardio',
  activity: 'run',
  startMin: 18 * 60,
  endMin: 19 * 60,
  netKcal: 0,
  lowKcal: 0,
  highKcal: 0,
  method: 'speed',
  ...over,
});

const rows = (over: Partial<EnergyRowsInput>) =>
  buildEnergyRows({
    from: TODAY,
    to: TODAY,
    sessionsByDay: new Map(),
    deviceActiveByDay: new Map(),
    intakeByDay: {},
    targets: TARGETS,
    enabled: true,
    body: BODY,
    plannedWeek: PLANNED_WEEK,
    ...over,
  });

const run10 = () => cardioEnergySession(cardio(), BODY, TZ)!;

describe('sessions', () => {
  it('AC-1: 10 km run in 60 min ⇒ 709 kcal net, 640–780, by speed (gross 779)', () => {
    const s = run10();
    expect(s).toMatchObject({ id: 'c1', source: 'cardio', activity: 'run', netKcal: 709, lowKcal: 640, highKcal: 780, method: 'speed' });
    expect(s.startMin).toBe(18 * 60);
    expect(s.endMin).toBe(19 * 60);
  });

  it('device rows are "device"; an entered total is net of the resting part (BR-3)', () => {
    const watch = cardioEnergySession(cardio({ source: 'apple_health', kcal: 650, kcalKind: 'active' }), BODY, TZ)!;
    expect(watch).toMatchObject({ source: 'device', method: 'device', netKcal: 650 });
    const treadmill = cardioEnergySession(cardio({ kcal: 779, kcalKind: 'total' }), BODY, TZ)!;
    expect(treadmill).toMatchObject({ source: 'cardio', method: 'device', netKcal: 709 });
  });

  it('no BMR ⇒ no estimate', () => {
    expect(cardioEnergySession(cardio(), { ...BODY, bmrKcal: null }, TZ)).toBeNull();
  });

  it('AC-3: 60 min of weights ⇒ 189 kcal from the table (light 3.5 MET)', () => {
    const g = gymEnergySession({ id: 'g1', localDate: TODAY, startedAt: at(TODAY, 7 * 60), endedAt: at(TODAY, 8 * 60) }, BODY, TZ)!;
    expect(g).toMatchObject({ source: 'gym', activity: 'gym', netKcal: 189, method: 'table', startMin: 7 * 60, endMin: 8 * 60 });
    const heavy = gymEnergySession({ id: 'g2', localDate: TODAY, startedAt: at(TODAY), endedAt: at(TODAY, 19 * 60) }, BODY, TZ, 'heavy')!;
    expect(heavy.netKcal).toBe(Math.round(5 * 74) - 70);
  });

  it('gym duration needs an end and 1–1440 min', () => {
    expect(gymDurationMin(at(TODAY), null)).toBeNull();
    expect(gymDurationMin(at(TODAY), at(TODAY))).toBeNull();
    expect(gymDurationMin(at(TODAY, 60), at(TODAY, 105))).toBe(45);
  });

  it('groups by day, sorted by start', () => {
    const map = groupSessions([
      { day: TODAY, session: session({ id: 'b', startMin: 600 }) },
      { day: TODAY, session: session({ id: 'n', startMin: null }) },
      { day: TODAY, session: session({ id: 'a', startMin: 300 }) },
    ]);
    expect(map.get(TODAY)!.map((s) => s.id)).toEqual(['a', 'b', 'n']);
  });
});

describe('A(d), BR-4', () => {
  it('without a device: Σ net of the sessions', () => {
    expect(dayActivity({ sessions: [session({ netKcal: 709 }), session({ id: 'g', source: 'gym', netKcal: 189, startMin: 420, endMin: 480 })], deviceActiveKcal: null })).toBe(898);
  });

  it('with a device all-day number: it, plus manual sessions no device session overlaps', () => {
    const sessions = [
      session({ id: 'd', source: 'device', netKcal: 650, startMin: 18 * 60, endMin: 19 * 60 }),
      session({ id: 'm1', netKcal: 709, startMin: 18 * 60 + 30, endMin: 19 * 60 + 30 }),
      session({ id: 'm2', source: 'gym', netKcal: 189, startMin: 7 * 60, endMin: 8 * 60 }),
    ];
    expect(dayActivity({ sessions, deviceActiveKcal: 1330 })).toBe(1330 + 189);
  });

  it('manual + watch at the same time without an all-day number counts once (dossier §8 manual test)', () => {
    const sessions = [
      session({ id: 'd', source: 'device', netKcal: 650 }),
      session({ id: 'm', netKcal: 709 }),
    ];
    expect(dayActivity({ sessions, deviceActiveKcal: null })).toBe(650);
  });

  it('device active energy: closed days from the summary, open days from the preferred source samples', () => {
    const raw: health.HealthSample[] = [
      { type: 'active_energy', value: 300, unit: 'kcal', start_at: at(TODAY, 600), local_date: TODAY, source: 'apple_health', source_id: 'a' },
      { type: 'active_energy', value: 200.4, unit: 'kcal', start_at: at(TODAY, 700), local_date: TODAY, source: 'apple_health', source_id: 'b' },
      { type: 'active_energy', value: 999, unit: 'kcal', start_at: at(TODAY, 700), local_date: TODAY, source: 'manual' },
    ];
    const map = deviceActiveByDay(
      [
        { local_date: '2026-12-10', active_kcal: 640 },
        { local_date: '2026-12-11', active_kcal: null },
      ],
      raw,
    );
    expect(map.get('2026-12-10')).toBe(640);
    expect(map.has('2026-12-11')).toBe(false);
    expect(map.get(TODAY)).toBe(500);
  });
});

describe('planned week (BR-5 manual fallback)', () => {
  it('program: days × light weights of its length; plannedUsual 110 for 4 × 60 min', () => {
    expect(PLANNED_WEEK).toHaveLength(4);
    expect(PLANNED_WEEK[0]).toMatchObject({ activity: 'gym', gymLevel: 'light', durationMin: 60 });
  });

  it('survey when there is no program; nothing for yoga / none or without a body', () => {
    const survey = parseSurveyTraining({ training: { kinds: ['cardio'], days: [2, 4, 4, 9] } });
    expect(survey).toEqual({ kinds: ['cardio'], days: [2, 4] });
    expect(plannedWeekSessions({ program: null, survey, body: BODY }).map((s) => s.activity)).toEqual(['other', 'other']);
    expect(plannedWeekSessions({ program: null, survey: { kinds: ['yoga'], days: [1] }, body: BODY })).toEqual([]);
    expect(plannedWeekSessions({ program: null, survey: { kinds: ['gym', 'none'], days: [1] }, body: BODY })).toEqual([]);
    expect(plannedWeekSessions({ program: { daysPerWeek: 3, sessionMinutes: null }, survey: null, body: { ...BODY, weightKg: null } })).toEqual([]);
    expect(parseSurveyTraining(null)).toBeNull();
  });
});

describe('targets', () => {
  it('the row in force: latest effective_from ≤ day, newest of a date wins', () => {
    const list: TargetRowLite[] = [
      { effectiveFrom: '2026-11-01', createdAt: '2026-11-01T00:00:00Z', kcal: 1900, tdeeKcal: 2600 },
      { effectiveFrom: '2026-12-01', createdAt: '2026-12-01T01:00:00Z', kcal: 1800, tdeeKcal: 2610 },
      { effectiveFrom: '2026-12-01', createdAt: '2026-12-01T02:00:00Z', kcal: 1790, tdeeKcal: 2604 },
    ];
    expect(targetOn(list, '2026-10-31')).toBeNull();
    expect(targetOn(list, '2026-11-30')?.kcal).toBe(1900);
    expect(targetOn(list, TODAY)?.kcal).toBe(1790);
  });
});

describe('rows (BR-5 → BR-8)', () => {
  const runDay = () => new Map([[TODAY, [run10()]]]);

  it('AC-2: run day, weights plan ⇒ usual 110 (fallback), +300, target 2,090, carbs +75 g', () => {
    const [row] = rows({ sessionsByDay: runDay() });
    expect(row!.activeKcal).toBe(709);
    expect(row!.usual).toEqual({ usualKcal: 110, source: 'fallback', daysWithData: 0 });
    expect(row!.bonus).toMatchObject({ bonusKcal: 300, carbsG: 75, capped: false });
    expect(row!.energy?.targetKcal).toBe(2090);
    expect(row!.planTargetKcal).toBe(1790);
    expect(row!.tdeeKcal).toBe(2604);
  });

  it('AC-3: weights 60 min ⇒ 189, no bonus (excess 79 ⇒ 40 < 50)', () => {
    const g = gymEnergySession({ id: 'g1', localDate: TODAY, startedAt: at(TODAY, 7 * 60), endedAt: at(TODAY, 8 * 60) }, BODY, TZ)!;
    const [row] = rows({ sessionsByDay: new Map([[TODAY, [g]]]) });
    expect(row!.activeKcal).toBe(189);
    expect(row!.bonus).toMatchObject({ excessKcal: 79, rawKcal: 40, bonusKcal: 0, belowMin: true });
    expect(row!.energy?.targetKcal).toBe(1790);
  });

  it('AC-4: 60 km ride in 3 h ⇒ 1,566 kcal, +500 (cap)', () => {
    const ride = cardioEnergySession(cardio({ activity: 'cycle', durationMin: 180, distanceM: 60_000 }), BODY, TZ)!;
    expect(ride.netKcal).toBe(1566);
    const [row] = rows({ sessionsByDay: new Map([[TODAY, [ride]]]) });
    expect(row!.bonus).toMatchObject({ bonusKcal: 500, capped: true, carbsG: 125 });
    expect(row!.energy?.targetKcal).toBe(2290);
  });

  it('AC-5: watch 1,330 all day, usual 650 (28-day device history) ⇒ +340', () => {
    const device = new Map<string, number>([[TODAY, 1330]]);
    for (let i = 1; i <= 20; i++) device.set(time.addDays(TODAY, -i), 650);
    const [row] = rows({ deviceActiveByDay: device });
    expect(row!.usual).toEqual({ usualKcal: 650, source: 'history', daysWithData: 20 });
    expect(row!.bonus.bonusKcal).toBe(340);
  });

  it('device day before 14 days of device data ⇒ (factor − 1.1) × BMR', () => {
    const [row] = rows({ deviceActiveByDay: new Map([[TODAY, 1330]]) });
    expect(row!.usual).toEqual({ usualKcal: Math.round(0.45 * 1680), source: 'fallback', daysWithData: 0 });
  });

  it('manual usual: mean of the 28 days before with a meal or a session logged (rest days count as 0)', () => {
    const intake: Record<string, number> = {};
    const sessions = new Map<string, EnergySession[]>([[TODAY, [run10()]]]);
    for (let i = 1; i <= 28; i++) {
      const d = time.addDays(TODAY, -i);
      intake[d] = 1800;
      if (i % 2 === 0) sessions.set(d, [session({ id: d, netKcal: 200 })]);
    }
    const [row] = rows({ sessionsByDay: sessions, intakeByDay: { ...intake, [TODAY]: 1950 } });
    expect(row!.usual).toEqual({ usualKcal: 100, source: 'history', daysWithData: 28 });
    expect(row!.bonus.bonusKcal).toBe(300); // round10(0.5 × 609) = 300
  });

  it('AC-6: ate 1,950 on the run day ⇒ −954 deficit, plan −814, 140 deeper', () => {
    const [row] = rows({ sessionsByDay: runDay(), intakeByDay: { [TODAY]: 1950 } });
    expect(row!.logged).toBe(true);
    expect(row!.intakeKcal).toBe(1950);
    expect(row!.energy).toEqual({ expenditureKcal: 2904, targetKcal: 2090, deficitKcal: -954, planDeficitKcal: -814, vsPlanKcal: -140 });
  });

  it('AC-7: setting off ⇒ target 1,790, no bonus', () => {
    const [row] = rows({ sessionsByDay: runDay(), enabled: false });
    expect(row!.bonus.bonusKcal).toBe(0);
    expect(row!.bonus.excessKcal).toBe(599);
    expect(row!.energy?.targetKcal).toBe(1790);
  });

  it('nothing logged ⇒ no deficit; unknown target ⇒ energy null; one row per day ascending', () => {
    const list = rows({ from: '2026-10-30', to: '2026-11-02', targets: TARGETS });
    expect(list.map((r) => r.day)).toEqual(['2026-10-30', '2026-10-31', '2026-11-01', '2026-11-02']);
    expect(list[0]!.energy).toBeNull();
    expect(list[2]!.energy).toMatchObject({ deficitKcal: null, vsPlanKcal: null, targetKcal: 1790 });
    expect(rows({ from: TODAY, to: '2026-12-01' })).toEqual([]);
  });

  it('a full year stays one pass (366 rows)', () => {
    const list = rows({ from: '2025-12-12', to: TODAY });
    expect(list).toHaveLength(366);
  });
});

describe('body', () => {
  it('Mifflin from the profile and the latest weight; target explanation as fallback', () => {
    const profile = { sex: 'male', birth_date: '1998-06-01', height_cm: 172, activity_level: 'moderate' };
    expect(energyBodyFrom({ profile, weightKg: 74, explanation: {}, today: TODAY, restHr: 62, hrMax: 188 })).toEqual({
      weightKg: 74,
      bmrKcal: 1680,
      age: 28,
      restHr: 62,
      hrMax: 188,
      activityFactor: 1.55,
    });
    expect(
      energyBodyFrom({ profile: null, weightKg: null, explanation: { bmrKcal: 1650.4, activityFactor: 1.375 }, today: TODAY, restHr: null, hrMax: null }),
    ).toEqual({ weightKg: null, bmrKcal: 1650, age: null, restHr: null, hrMax: null, activityFactor: 1.375 });
  });
});
