import type { Holiday } from '../time/holidays';
import { dueReminders, holidayReminderFact, inQuietHours, wakingDayShare, workoutReminderDue, type ReminderFacts } from './reminders';

const base: ReminderFacts = {
  today: '2026-12-15',
  nowMin: 14 * 60 + 5,
  quietStartMin: 22 * 60 + 30,
  quietEndMin: 6 * 60 + 30,
  mutedTopics: [],
  maxPerDay: 3,
  remindersToday: 0,
  resting: false,
  hideNumbers: false,
  lunchLogged: true,
  waterMl: 2000,
  waterTargetMl: 2500,
  daysSinceWeighIn: 0,
};
const kinds = (f: Partial<ReminderFacts>) => dueReminders({ ...base, ...f }).map((r) => r.kind);

describe('inQuietHours', () => {
  it('handles a night window that crosses midnight', () => {
    expect(inQuietHours(23 * 60, 22 * 60 + 30, 6 * 60 + 30)).toBe(true);
    expect(inQuietHours(3 * 60, 22 * 60 + 30, 6 * 60 + 30)).toBe(true);
    expect(inQuietHours(6 * 60 + 30, 22 * 60 + 30, 6 * 60 + 30)).toBe(false);
    expect(inQuietHours(12 * 60, 22 * 60 + 30, 6 * 60 + 30)).toBe(false);
  });
  it('handles a same-day window and an empty one', () => {
    expect(inQuietHours(13 * 60, 12 * 60, 14 * 60)).toBe(true);
    expect(inQuietHours(15 * 60, 12 * 60, 14 * 60)).toBe(false);
    expect(inQuietHours(15 * 60, 9 * 60, 9 * 60)).toBe(false);
  });
});

describe('wakingDayShare', () => {
  it('is 0 at wake-up, 1 at bedtime, linear in between', () => {
    expect(wakingDayShare(6 * 60, 6 * 60, 22 * 60)).toBe(0);
    expect(wakingDayShare(14 * 60, 6 * 60, 22 * 60)).toBe(0.5);
    expect(wakingDayShare(22 * 60, 6 * 60, 22 * 60)).toBe(1);
  });
});

describe('dueReminders', () => {
  it('reminds about lunch after 14:00 only when no lunch is logged', () => {
    expect(kinds({ lunchLogged: false })).toEqual(['meal_reminder']);
    expect(kinds({ lunchLogged: true })).toEqual([]);
    expect(kinds({ lunchLogged: null })).toEqual([]);
    expect(kinds({ lunchLogged: false, nowMin: 13 * 60 + 59 })).toEqual([]);
  });

  it('one dedupe key per day and slot', () => {
    expect(dueReminders({ ...base, lunchLogged: false })[0]!.dedupeKey).toBe('meal_reminder:lunch:2026-12-15');
  });

  it('reminds about water only when clearly behind the waking-day pace', () => {
    // 18:30 with quiet 22:30–06:30: 12 of 16 waking hours gone → pace 1,875 ml of 2,500.
    expect(kinds({ nowMin: 18 * 60 + 30, waterMl: 1300 })).toEqual(['water_reminder']);
    expect(kinds({ nowMin: 18 * 60 + 30, waterMl: 1500 })).toEqual([]);
    expect(kinds({ nowMin: 14 * 60 + 30, waterMl: 0 })).toEqual([]); // before 15:00
    expect(kinds({ nowMin: 18 * 60 + 30, waterMl: null })).toEqual([]);
    expect(kinds({ nowMin: 18 * 60 + 30, waterMl: 100, waterTargetMl: null })).toEqual([]);
  });

  it('reminds to weigh in the morning after 3 days without a weigh-in', () => {
    expect(kinds({ nowMin: 7 * 60, daysSinceWeighIn: 3 })).toEqual(['weigh_reminder']);
    expect(kinds({ nowMin: 7 * 60, daysSinceWeighIn: 2 })).toEqual([]);
    expect(kinds({ nowMin: 12 * 60, daysSinceWeighIn: 5 })).toEqual([]);
    expect(kinds({ nowMin: 7 * 60, daysSinceWeighIn: null })).toEqual([]);
  });

  it('never nudges to weigh when numbers are hidden', () => {
    expect(kinds({ nowMin: 7 * 60, daysSinceWeighIn: 5, hideNumbers: true })).toEqual([]);
  });

  it('stays silent in quiet hours and in rest mode', () => {
    expect(kinds({ nowMin: 23 * 60, lunchLogged: false })).toEqual([]);
    expect(kinds({ lunchLogged: false, resting: true })).toEqual([]);
  });

  it('respects muted topics and the daily cap', () => {
    const behind = { nowMin: 18 * 60 + 30, waterMl: 0, lunchLogged: false };
    expect(kinds({ ...behind, mutedTopics: ['meal'] })).toEqual(['water_reminder']);
    expect(kinds({ ...behind, maxPerDay: 3, remindersToday: 2 })).toEqual(['meal_reminder']);
    expect(kinds({ ...behind, maxPerDay: 1, remindersToday: 1 })).toEqual([]);
  });
});

describe('workout reminder (WRK-35)', () => {
  // Pull at 18:00, remind 30 minutes before.
  const workout = { startMin: 18 * 60, remindBeforeMin: 30, name: 'Pull' };

  it('fires from start − lead up to the start, not after', () => {
    expect(workoutReminderDue(workout, 17 * 60 + 29)).toBe(false);
    expect(workoutReminderDue(workout, 17 * 60 + 30)).toBe(true);
    expect(workoutReminderDue(workout, 17 * 60 + 59)).toBe(true);
    expect(workoutReminderDue(workout, 18 * 60)).toBe(false);
  });

  it('ignores a missing session, a zero or invalid lead and an invalid start', () => {
    expect(workoutReminderDue(null, 17 * 60 + 45)).toBe(false);
    expect(workoutReminderDue(undefined, 17 * 60 + 45)).toBe(false);
    expect(workoutReminderDue({ ...workout, remindBeforeMin: 0 }, 17 * 60 + 59)).toBe(false);
    expect(workoutReminderDue({ ...workout, remindBeforeMin: Number.NaN }, 17 * 60 + 59)).toBe(false);
    expect(workoutReminderDue({ ...workout, startMin: 1440 }, 1439)).toBe(false);
  });

  it('a start just after midnight reminds from midnight (no carry into the evening before)', () => {
    const early = { startMin: 10, remindBeforeMin: 30, name: 'Legs' };
    expect(workoutReminderDue(early, 0)).toBe(true);
    expect(workoutReminderDue(early, 23 * 60 + 50)).toBe(false);
  });

  it('pushes the name, the HH:MM start, the Train link and one key per day', () => {
    expect(dueReminders({ ...base, nowMin: 17 * 60 + 45, workout })).toEqual([
      { kind: 'workout_reminder', params: { name: 'Pull', time: '18:00' }, link: '/train', dedupeKey: 'workout_reminder:2026-12-15' },
    ]);
    expect(dueReminders({ ...base, nowMin: 6 * 60 + 40, workout: { startMin: 7 * 60 + 5, remindBeforeMin: 60, name: '  Upper\nA ' } })[0]!.params).toEqual({
      name: 'Upper A',
      time: '07:05',
    });
  });

  it('stays silent when muted, in quiet hours, in rest mode and without a session', () => {
    const at = { nowMin: 17 * 60 + 45, workout };
    expect(kinds({ ...at, mutedTopics: ['workout'] })).toEqual([]);
    expect(kinds({ ...at, resting: true })).toEqual([]);
    expect(kinds({ ...at, workout: null })).toEqual([]);
    expect(kinds({ ...at, quietStartMin: 17 * 60, quietEndMin: 6 * 60 })).toEqual([]);
  });

  it('counts against the daily cap and goes first, since it is tied to a clock time', () => {
    const busy = { nowMin: 17 * 60 + 45, workout, lunchLogged: false, waterMl: 0 };
    expect(kinds(busy)).toEqual(['workout_reminder', 'meal_reminder', 'water_reminder']);
    expect(kinds({ ...busy, maxPerDay: 3, remindersToday: 2 })).toEqual(['workout_reminder']);
    expect(kinds({ ...busy, maxPerDay: 3, remindersToday: 3 })).toEqual([]);
  });

  it('is pushed by the server in the same window', () => {
    expect(kinds({ nowMin: 17 * 60 + 45, workout, unattended: true })).toEqual(['workout_reminder']);
  });
});

describe('dueReminders, unattended (server push while the app is closed)', () => {
  const push = (f: Partial<ReminderFacts>) => kinds({ ...f, unattended: true });

  it('pushes the lunch reminder between 14:00 and 16:00 only', () => {
    expect(push({ lunchLogged: false, nowMin: 14 * 60 })).toEqual(['meal_reminder']);
    expect(push({ lunchLogged: false, nowMin: 15 * 60 + 59 })).toEqual(['meal_reminder']);
    expect(push({ lunchLogged: false, nowMin: 16 * 60 })).toEqual([]);
    // The app itself still shows it later in the day (inbox only, nobody is woken up).
    expect(kinds({ lunchLogged: false, nowMin: 20 * 60 })).toEqual(['meal_reminder']);
  });

  it('pushes no water reminder in the last 2 hours before bedtime', () => {
    // Quiet hours start 22:30 → last pushed water reminder before 20:30.
    expect(push({ nowMin: 20 * 60 + 29, waterMl: 0 })).toEqual(['water_reminder']);
    expect(push({ nowMin: 20 * 60 + 30, waterMl: 0 })).toEqual([]);
    expect(push({ nowMin: 22 * 60, waterMl: 0 })).toEqual([]);
    expect(kinds({ nowMin: 22 * 60, waterMl: 0 })).toEqual(['water_reminder']);
  });

  it('handles a bedtime after midnight', () => {
    // Quiet 01:00–09:00: at 22:00 there are 3 hours left, at 23:30 only 90 minutes.
    const late = { quietStartMin: 60, quietEndMin: 9 * 60, waterMl: 0 };
    expect(push({ ...late, nowMin: 22 * 60 })).toEqual(['water_reminder']);
    expect(push({ ...late, nowMin: 23 * 60 + 30 })).toEqual([]);
  });

  it('keeps the morning weigh-in rule unchanged', () => {
    expect(push({ nowMin: 7 * 60, daysSinceWeighIn: 4 })).toEqual(['weigh_reminder']);
    expect(push({ nowMin: 5 * 60, daysSinceWeighIn: 4 })).toEqual([]); // still quiet hours
  });
});

describe('holiday reminder (WRK-48)', () => {
  const tet: Holiday = { code: 'tet', from: '2027-02-04', to: '2027-02-10' };
  const day = (date: string, name: string | null, status = 'upcoming') => ({ date, session: name ? { name } : null, status });
  const fact = holidayReminderFact(tet, [
    day('2027-02-03', 'Legs'),
    day('2027-02-04', null, 'rest'),
    day('2027-02-05', 'Upper'),
    day('2027-02-06', 'Lower'),
    day('2027-02-11', 'Push'),
  ])!;
  const eve: Partial<ReminderFacts> = { today: '2027-02-03', nowMin: 20 * 60, holiday: fact };

  it('counts only the sessions on the days off and says nothing when there are none', () => {
    expect(fact).toEqual({ holiday: tet, sessions: 2, firstDate: '2027-02-05', name: 'Upper' });
    expect(holidayReminderFact(tet, [day('2027-02-04', null, 'rest'), day('2027-02-11', 'Push')])).toBeNull();
    expect(holidayReminderFact(tet, [day('2027-02-05', 'Upper', 'done')])).toBeNull();
    expect(holidayReminderFact(null, [day('2027-02-05', 'Upper')])).toBeNull();
  });

  it('is sent from 20:00 and opens the first session', () => {
    expect(dueReminders({ ...base, ...eve })).toEqual([
      {
        kind: 'workout_reminder',
        params: { holiday: 'tet', from: '2027-02-04', to: '2027-02-10', sessions: 2, name: 'Upper' },
        link: '/train?date=2027-02-05',
        dedupeKey: 'workout_reminder:holiday:2027-02-03',
      },
    ]);
    expect(kinds({ ...eve, nowMin: 20 * 60 - 1 })).toEqual([]);
  });

  it('does not use up the daily cap, but a cap of 0 means no reminders at all', () => {
    expect(kinds({ ...eve, remindersToday: 3 })).toEqual(['workout_reminder']);
    expect(kinds({ ...eve, maxPerDay: 1, lunchLogged: false })).toEqual(['workout_reminder', 'meal_reminder']);
    expect(kinds({ ...eve, maxPerDay: 0 })).toEqual([]);
  });

  it('stays quiet at night, in rest mode and with the topic muted', () => {
    expect(kinds({ ...eve, nowMin: 23 * 60 })).toEqual([]);
    expect(kinds({ ...eve, resting: true })).toEqual([]);
    expect(kinds({ ...eve, mutedTopics: ['workout'] })).toEqual([]);
  });
});
