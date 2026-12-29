import { dayChoice, draftOf, fieldsOfDraft, reminderInfo, reminderOptions, withDay, withTime } from '../draft';
import type { Note, NoteFields } from '../rows';

/** Tuesday 29 December 2026, 14:20. */
const NOW = { today: '2026-12-29', nowMin: 14 * 60 + 20 };
const TOMORROW = '2026-12-30';
const fields = (f: Partial<NoteFields> = {}): NoteFields => ({ title: 'Đi chợ', date: null, timeMin: null, remindBeforeMin: null, ...f });
const saved = (f: Partial<Note> = {}): Note => ({ ...fields(), id: 'a', doneAt: null, createdAt: '2026-12-20T09:00:00.000Z', ...f });

describe('draftOf and fieldsOfDraft', () => {
  it('gives a saved note back unchanged', () => {
    const list = [
      fields(),
      fields({ date: TOMORROW }),
      fields({ date: TOMORROW, remindBeforeMin: 1440 }),
      fields({ date: '2027-01-09', timeMin: 0, remindBeforeMin: 30 }),
      fields({ date: TOMORROW, timeMin: 480 }),
    ];
    for (const f of list) expect(fieldsOfDraft(draftOf(f, NOW))).toEqual(f);
  });

  it('starts a tapped hour with a reminder at that time', () => {
    expect(fieldsOfDraft(draftOf({ date: TOMORROW, timeMin: 480 }, NOW))).toEqual(fields({ title: '', date: TOMORROW, timeMin: 480, remindBeforeMin: 0 }));
    expect(draftOf({}, NOW)).toMatchObject({ title: '', date: null, isTimed: false, remind: null });
  });

  it('trims the title', () => {
    expect(fieldsOfDraft({ ...draftOf({}, NOW), title: '  Mua sữa ' }).title).toBe('Mua sữa');
  });
});

describe('the day', () => {
  it('knows which chip is on', () => {
    expect(dayChoice(draftOf(fields(), NOW), NOW)).toBe('none');
    expect(dayChoice(draftOf(fields({ date: NOW.today }), NOW), NOW)).toBe('today');
    expect(dayChoice(draftOf(fields({ date: TOMORROW }), NOW), NOW)).toBe('tomorrow');
    expect(dayChoice(draftOf(fields({ date: '2027-01-09' }), NOW), NOW)).toBe('pick');
    expect(dayChoice(draftOf(fields({ date: '2026-12-28' }), NOW), NOW)).toBe('pick');
  });

  it('opens the grid without changing the day', () => {
    const draft = withDay(draftOf(fields({ date: TOMORROW }), NOW), 'pick', NOW);
    expect(draft).toMatchObject({ isPicking: true, date: TOMORROW });
    expect(withDay(draft, 'today', NOW)).toMatchObject({ isPicking: false, date: NOW.today });
  });

  it('drops the time and the reminder without a day, and brings them back with one', () => {
    const draft = withDay(draftOf(fields({ date: TOMORROW, timeMin: 480, remindBeforeMin: 10 }), NOW), 'none', NOW);
    expect(fieldsOfDraft(draft)).toEqual(fields());
    expect(fieldsOfDraft(withDay(draft, 'today', NOW))).toEqual(fields({ date: NOW.today, timeMin: 480, remindBeforeMin: 10 }));
  });
});

describe('the time', () => {
  it('starts at the next hour today and at 8:00 on other days', () => {
    expect(withTime(draftOf(fields({ date: NOW.today }), NOW), true, NOW)).toMatchObject({ clock: 15 * 60, remind: 0 });
    expect(withTime(draftOf(fields({ date: TOMORROW }), NOW), true, NOW)).toMatchObject({ clock: 8 * 60, remind: 0 });
    // 23:00 is the last hour of the day.
    expect(withTime(draftOf(fields({ date: NOW.today }), NOW), true, { ...NOW, nowMin: 23 * 60 + 10 }).clock).toBe(8 * 60);
  });

  it('switches off to a day without a reminder and remembers the time', () => {
    const off = withTime(draftOf(fields({ date: TOMORROW, timeMin: 615, remindBeforeMin: 30 }), NOW), false, NOW);
    expect(fieldsOfDraft(off)).toEqual(fields({ date: TOMORROW }));
    expect(fieldsOfDraft(withTime(off, true, NOW))).toEqual(fields({ date: TOMORROW, timeMin: 615, remindBeforeMin: 0 }));
  });
});

it('offers the reminders in the drawn order', () => {
  expect(reminderOptions(fields({ date: TOMORROW, timeMin: 480 }))).toEqual([0, 10, 30, 60, 1440, null]);
  expect(reminderOptions(fields({ date: TOMORROW }))).toEqual([null, 0, 1440]);
});

describe('reminderInfo', () => {
  const timed = (remindBeforeMin: NoteFields['remindBeforeMin'], timeMin = 480, date = TOMORROW) => fields({ date, timeMin, remindBeforeMin });

  it('says when the app reminds', () => {
    expect(reminderInfo(timed(null), NOW)).toEqual({ key: 'none' });
    expect(reminderInfo(timed(0), NOW)).toEqual({ key: 'at', date: TOMORROW, minute: 480 });
    expect(reminderInfo(timed(10), NOW)).toEqual({ key: 'at', date: TOMORROW, minute: 470 });
    expect(reminderInfo(timed(1440, 480, '2027-01-09'), NOW)).toEqual({ key: 'dayBefore', date: '2027-01-08', minute: 480 });
    // Half an hour before 0:10 is still the day before.
    expect(reminderInfo(timed(30, 10), NOW)).toEqual({ key: 'at', date: NOW.today, minute: 1420 });
  });

  it('reminds in the morning of a day without a time', () => {
    expect(reminderInfo(fields({ date: TOMORROW, remindBeforeMin: 0 }), NOW)).toEqual({ key: 'at', date: TOMORROW, minute: 480 });
    expect(reminderInfo(fields({ date: '2027-01-09', remindBeforeMin: 1440 }), NOW)).toEqual({ key: 'at', date: '2027-01-08', minute: 480 });
  });

  it('says that an early moment has passed: the server then takes the time of the note', () => {
    expect(reminderInfo(timed(60, 15 * 60, NOW.today), NOW)).toEqual({ key: 'moved', date: NOW.today, minute: 15 * 60 });
    expect(reminderInfo(timed(1440), NOW)).toEqual({ key: 'moved', date: TOMORROW, minute: 480 });
  });

  it('says that nothing comes when the time has passed, also in this minute', () => {
    expect(reminderInfo(timed(0, NOW.nowMin, NOW.today), NOW)).toEqual({ key: 'passed' });
    expect(reminderInfo(timed(10, 600, NOW.today), NOW)).toEqual({ key: 'passed' });
    expect(reminderInfo(fields({ date: NOW.today, remindBeforeMin: 0 }), NOW)).toEqual({ key: 'passed' });
  });

  it('does not promise a second reminder for a saved note that was left alone', () => {
    const plan = timed(1440);
    expect(reminderInfo(plan, NOW, saved(plan))).toEqual({ key: 'was', date: NOW.today, minute: 480 });
    // Another reminder is a new plan for the server.
    expect(reminderInfo(timed(60), NOW, saved(plan))).toEqual({ key: 'at', date: TOMORROW, minute: 420 });
    expect(reminderInfo(timed(0), NOW, saved(timed(0)))).toEqual({ key: 'at', date: TOMORROW, minute: 480 });
  });

  it('does not promise anything for a note that is done', () => {
    expect(reminderInfo(timed(0), NOW, saved({ ...timed(0), doneAt: '2026-12-29T01:00:00.000Z' }))).toEqual({ key: 'done' });
  });
});
