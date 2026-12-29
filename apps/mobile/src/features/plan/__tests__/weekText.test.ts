import { coach } from '@aurafit/core';
import { createInstance } from 'i18next';

import en from '@/i18n/en/plan.json';
import vi from '@/i18n/vi/plan.json';

import { knownFocus, knownObstacle, swapOptions, taskPlace, taskReason, type ReasonContext } from '../weekText';

const CODES = Object.keys(coach.WEEKLY_TASK_INFO) as coach.WeeklyTaskCode[];
const ctx = (over: Partial<ReasonContext> = {}): ReasonContext => ({
  changed: false,
  focus: [],
  sessionNames: ['Push', 'Pull', 'Legs', 'Upper'],
  weighIns: 6,
  loggedDays: 8,
  nights: 5,
  ...over,
});
const textIn = (lng: 'vi' | 'en') => {
  const i18n = createInstance();
  void i18n.init({ lng, ns: ['plan'], resources: { vi: { plan: vi }, en: { plan: en } }, interpolation: { escapeValue: false } });
  return i18n.getFixedT(lng, 'plan');
};

describe('taskReason', () => {
  it('has a sentence for every task in both languages', () => {
    for (const lng of ['vi', 'en'] as const) {
      const t = textIn(lng);
      for (const code of CODES) {
        for (const c of [ctx(), ctx({ changed: true }), ctx({ focus: ['nutrition'] }), ctx({ sessionNames: [], weighIns: 0, nights: 0 })]) {
          const reason = taskReason(code, c);
          expect(t(`tab.week.why.${reason.key}`, { ...reason })).toMatch(/^[^{]+\.$/);
        }
      }
    }
  });

  it('puts the first priority of the user before the general reason', () => {
    expect(taskReason('protein_days', ctx({ focus: ['nutrition', 'sleep'] }))).toEqual({ key: 'focusFood' });
    expect(taskReason('protein_days', ctx({ focus: ['sleep', 'nutrition'] }))).toEqual({ key: 'protein' });
    expect(taskReason('bedtime', ctx({ focus: ['sleep'] }))).toEqual({ key: 'focusSleep' });
    expect(taskReason('walk_20', ctx({ focus: ['cardio'] }))).toEqual({ key: 'focusCardio' });
  });

  it('names the sessions of the week once each', () => {
    const reason = taskReason('sessions', ctx({ sessionNames: ['Push', 'Pull', 'Push', 'Legs'] }));
    expect(reason).toEqual({ key: 'sessions', names: 'Push, Pull, Legs' });
    expect(textIn('vi')('tab.week.why.sessions', { names: 'Push, Pull, Legs, Upper' })).toBe('Push, Pull, Legs, Upper như bạn đã đặt.');
    expect(taskReason('sessions', ctx({ sessionNames: [] }))).toEqual({ key: 'sessionsPlain' });
  });

  it('asks for weigh-ins only while they are missing', () => {
    expect(taskReason('checkin_days', ctx({ weighIns: 3 }))).toEqual({ key: 'checkinNeed' });
    expect(taskReason('checkin_days', ctx({ weighIns: 4, loggedDays: 10 }))).toEqual({ key: 'checkinEnough' });
    // Enough weigh-ins, too few meals: neither sentence would be true.
    expect(taskReason('checkin_days', ctx({ weighIns: 4, loggedDays: 9 }))).toEqual({ key: 'checkinKeep' });
  });

  it('says "a bit earlier than usual" only when the usual is known', () => {
    expect(taskReason('bedtime', ctx({ nights: 3 }))).toEqual({ key: 'bedtimeStep' });
    expect(taskReason('bedtime', ctx({ nights: 2 }))).toEqual({ key: 'bedtime' });
  });

  it('tells first that a task was just changed', () => {
    for (const code of CODES) expect(taskReason(code, ctx({ changed: true, focus: ['nutrition'] }))).toEqual({ key: 'changed' });
  });
});

describe('taskPlace', () => {
  it('sends every task to the screen where it is logged', () => {
    expect(CODES.map(taskPlace).filter((p) => !p)).toEqual([]);
    expect(taskPlace('checkin_days')).toBe('checkin');
    expect(taskPlace('sessions')).toBe('/train');
  });
});

describe('swapOptions', () => {
  const input = { plannedSessions: 4, bedtimes: [] };
  const codes = (list: coach.WeeklyTask[]) => list.map((x) => x.code);
  const week: coach.WeeklyTask[] = [
    { code: 'protein_days', target: 4 },
    { code: 'sessions', target: 4 },
    { code: 'checkin_days', target: 3 },
  ];

  it('keeps its order while another task is tried out', () => {
    const before = swapOptions(week, 0, week[0]!, input);
    const after = swapOptions([before[2]!, week[1]!, week[2]!], 0, week[0]!, input);
    expect(after).toEqual(before);
    expect(codes(before)[0]).toBe('protein_days');
  });

  it('gives the first task back as it was', () => {
    expect(swapOptions(week, 2, week[2]!, input)[0]).toEqual({ code: 'checkin_days', target: 3 });
    const lunch: coach.WeeklyTask = { code: 'lunch_days', target: 7 };
    const swapped: coach.WeeklyTask[] = [{ code: 'meals_days', target: 5 }, week[1]!, week[2]!];
    expect(swapOptions(swapped, 0, lunch, input)[0]).toBe(lunch);
  });

  it('starts over when another kind of task took the place in the meantime', () => {
    const thin: coach.WeeklyTask[] = [{ code: 'checkin_days', target: 5 }];
    expect(codes(swapOptions(thin, 0, week[0]!, input))).toEqual(['checkin_days', 'bedtime', 'water_days']);
    const lunch: coach.WeeklyTask[] = [{ code: 'lunch_days', target: 7 }];
    expect(codes(swapOptions(lunch, 0, week[0]!, input))[0]).toBe('lunch_days');
  });

  it('never offers a task the week already has', () => {
    const four: coach.WeeklyTask[] = [...week, { code: 'water_days', target: 5 }];
    expect(codes(swapOptions(four, 2, four[2]!, input))).toEqual(['checkin_days', 'bedtime']);
    // The task that was at index 2 has moved to index 3 in the meantime.
    const moved: coach.WeeklyTask[] = [week[0]!, week[1]!, { code: 'bedtime', target: 5, atMin: 1395 }, week[2]!];
    expect(codes(swapOptions(moved, 2, week[2]!, input))).toEqual(['bedtime', 'water_days']);
  });
});

describe('survey answers', () => {
  it('have a line for each known answer, none for the rest', () => {
    for (const lng of ['vi', 'en'] as const) {
      const t = textIn(lng);
      for (const key of ['time', 'motivation', 'start', 'emotional', 'schedule']) {
        const known = knownObstacle(key);
        expect(t(`tab.week.obstacle.${known!}`)).toMatch(/\.$/);
      }
    }
    expect(knownObstacle('something_new')).toBeNull();
    expect(knownObstacle(null)).toBeNull();
    expect(knownFocus('sleep')).toBe('sleep');
    expect(knownFocus(undefined)).toBeNull();
  });
});
