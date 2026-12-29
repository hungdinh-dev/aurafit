import {
  compareNotes,
  defaultReminder,
  NOTE_DAY_REMINDER_MIN,
  NOTE_REMINDERS,
  NOTE_TITLE_MAX,
  noteBucket,
  reminderAt,
  reminderChoices,
  splitNoteLines,
  todayNotes,
  type NoteLike,
  type NoteReminder,
} from './noteList';

/** Tuesday 29 December 2026, 14:00. */
const NOW = { today: '2026-12-29', nowMin: 14 * 60 };

let created = 0;
function note(id: string, fields: Partial<NoteLike> = {}): NoteLike {
  created += 1;
  return { id, title: id, date: null, timeMin: null, doneAt: null, createdAt: new Date(Date.UTC(2026, 11, 1, 0, created)).toISOString(), ...fields };
}
const ids = (list: readonly NoteLike[]) => list.map((n) => n.id);

describe('splitNoteLines', () => {
  it('makes one note per line and drops the empty ones', () => {
    expect(splitNoteLines('mua sữa\n\n  8h mai đi chợ  \r\n\t\r\ngọi mẹ')).toEqual(['mua sữa', '8h mai đi chợ', 'gọi mẹ']);
    expect(splitNoteLines('')).toEqual([]);
    expect(splitNoteLines(' \n---\n* * *\n[ ]\n1.')).toEqual([]);
  });

  it('takes the bullets of a pasted list away', () => {
    expect(
      splitNoteLines('- mua sữa\n• mua trứng\n* mua rau\n1. mua cá\n2) mua gạo\n[ ] mua thịt\n- [ ] mua muối\n- [x] mua đường\n☐ mua chanh\n– mua ớt\n-mua hành'),
    ).toEqual(['mua sữa', 'mua trứng', 'mua rau', 'mua cá', 'mua gạo', 'mua thịt', 'mua muối', 'mua đường', 'mua chanh', 'mua ớt', 'mua hành']);
  });

  it('leaves numbers that belong to the text', () => {
    const lines = ['1.5 kg thịt', '31/12 đi chơi', '-5 kg mục tiêu', '+84 mã vùng', '8h mai họp', '2.000đ tiền gửi xe', '3 quả trứng'];
    expect(splitNoteLines(lines.join('\n'))).toEqual(lines);
  });

  it('stops at 30 notes of 300 characters', () => {
    const many = splitNoteLines(Array.from({ length: 50 }, (_, i) => `việc ${i + 1}`).join('\n'));
    expect(many).toHaveLength(30);
    expect(many[29]).toBe('việc 30');
    expect(splitNoteLines(`- ${'a'.repeat(500)}`)).toEqual(['a'.repeat(NOTE_TITLE_MAX)]);
  });

  it('joins accents that arrive as separate marks', () => {
    expect(splitNoteLines('- mua sữa'.normalize('NFD'))).toEqual(['mua sữa']);
  });

  it('stays fast on a very long paste', () => {
    const start = performance.now();
    splitNoteLines('- '.repeat(200_000));
    splitNoteLines('1.'.repeat(200_000));
    splitNoteLines('\n'.repeat(400_000));
    expect(performance.now() - start).toBeLessThan(1000);
  });
});

describe('noteBucket', () => {
  it.each<[string, Partial<NoteLike>, string]>([
    ['yesterday', { date: '2026-12-28' }, 'overdue'],
    ['yesterday, late', { date: '2026-12-28', timeMin: 23 * 60 }, 'overdue'],
    ['today', { date: '2026-12-29' }, 'today'],
    ['today, later', { date: '2026-12-29', timeMin: 20 * 60 }, 'today'],
    ['today, an hour ago', { date: '2026-12-29', timeMin: 13 * 60 }, 'today'],
    ['today, more than an hour ago', { date: '2026-12-29', timeMin: 13 * 60 - 1 }, 'overdue'],
    ['tomorrow', { date: '2026-12-30', timeMin: 0 }, 'upcoming'],
    ['without a date', {}, 'someday'],
    ['ticked', { date: '2026-12-28', doneAt: '2026-12-29T01:00:00Z' }, 'done'],
  ])('%s', (_name, fields, bucket) => {
    expect(noteBucket(note('a', fields), NOW)).toBe(bucket);
  });
});

describe('compareNotes', () => {
  const sorted = (list: NoteLike[]) => ids([...list].sort(compareNotes));

  it('puts dated notes in order of day, then clock, then the ones without a time', () => {
    expect(
      sorted([
        note('fri', { date: '2027-01-01' }),
        note('tue', { date: '2026-12-29' }),
        note('tue 20:00', { date: '2026-12-29', timeMin: 20 * 60 }),
        note('mon', { date: '2026-12-28' }),
        note('tue 08:00', { date: '2026-12-29', timeMin: 8 * 60 }),
        note('fri 00:00', { date: '2027-01-01', timeMin: 0 }),
      ]),
    ).toEqual(['mon', 'tue 08:00', 'tue 20:00', 'tue', 'fri 00:00', 'fri']);
  });

  it('puts the newest first without a date, whatever the format of the timestamp', () => {
    expect(
      sorted([
        note('old', { createdAt: '2026-12-28T10:00:00.000Z' }),
        note('new', { createdAt: '2026-12-29T09:00:00.5+00:00' }),
        note('newest', { createdAt: '2026-12-29T17:00:00.123456+07:00' }),
      ]),
    ).toEqual(['newest', 'new', 'old']);
  });

  it('keeps a pasted list in the order it was typed', () => {
    // The app stamps the first line as the newest one.
    const paste = ['trứng', 'sữa', 'rau'].map((id, i) => note(id, { date: '2026-12-30', createdAt: new Date(Date.UTC(2026, 11, 29) - i).toISOString() }));
    expect(sorted([paste[2]!, paste[0]!, paste[1]!])).toEqual(['trứng', 'sữa', 'rau']);
  });

  it('puts the last ticked first, and falls back to the id', () => {
    expect(
      sorted([
        note('morning', { doneAt: '2026-12-29T01:00:00Z' }),
        note('noon', { doneAt: '2026-12-29T05:00:00Z' }),
        note('open'),
      ]),
    ).toEqual(['open', 'noon', 'morning']);
    const same = { createdAt: '2026-12-29T01:00:00Z' };
    expect(sorted([note('b', same), note('a', same)])).toEqual(['a', 'b']);
    expect(compareNotes(note('a', same), note('a', same))).toBe(0);
  });
});

describe('todayNotes', () => {
  const list = [
    note('someday, old'),
    note('next week', { date: '2027-01-05' }),
    note('today', { date: '2026-12-29' }),
    note('late', { date: '2026-12-20' }),
    note('today 20:00', { date: '2026-12-29', timeMin: 20 * 60 }),
    note('ticked before', { date: '2026-12-29', doneAt: '2026-12-29T01:00:00Z' }),
    note('today 08:00', { date: '2026-12-29', timeMin: 8 * 60 }),
    note('someday, new'),
  ];

  it('shows late notes, the ones of today, then the ones without a date', () => {
    expect(todayNotes(list, NOW, { limit: 10 })).toMatchObject({ open: 6, total: 7 });
    expect(ids(todayNotes(list, NOW, { limit: 10 }).shown)).toEqual(['late', 'today 08:00', 'today 20:00', 'today', 'someday, new', 'someday, old']);
  });

  it('cuts the list, not the counts', () => {
    const card = todayNotes(list, NOW, { limit: 3 });
    expect(ids(card.shown)).toEqual(['late', 'today 08:00', 'today 20:00']);
    expect(card).toMatchObject({ open: 6, total: 7 });
    expect(todayNotes(list, NOW, { limit: 0 }).shown).toEqual([]);
    expect(todayNotes([], NOW, { limit: 3 })).toEqual({ shown: [], open: 0, total: 0 });
  });

  it('leaves a note ticked in this visit where it was', () => {
    const before = ids(todayNotes(list, NOW, { limit: 4 }).shown);
    const ticked = list.map((n) => (n.id === 'today 08:00' ? { ...n, doneAt: '2026-12-29T07:00:00Z' } : n));
    const after = todayNotes(ticked, NOW, { limit: 4, keepDone: new Set(['today 08:00']) });
    expect(ids(after.shown)).toEqual(before);
    expect(after).toMatchObject({ open: 5, total: 6 });
    // Next visit: gone, and the next note takes its place.
    expect(ids(todayNotes(ticked, NOW, { limit: 4 }).shown)).toEqual(['late', 'today 20:00', 'today', 'someday, new']);
  });

  it('does not pull a ticked note of another day into today', () => {
    const upcoming = [note('next week', { date: '2027-01-05', doneAt: '2026-12-29T07:00:00Z' })];
    expect(todayNotes(upcoming, NOW, { limit: 5, keepDone: new Set(['next week']) })).toEqual({ shown: [], open: 0, total: 0 });
  });
});

describe('reminders', () => {
  const at = (date: string | null, timeMin: number | null, remindBeforeMin: NoteReminder | null) => ({ date, timeMin, remindBeforeMin });

  it('reminds a timed note at its time and leaves the others quiet', () => {
    expect(defaultReminder({ date: '2026-12-30', timeMin: 480 })).toBe(0);
    expect(defaultReminder({ date: '2026-12-30', timeMin: null })).toBeNull();
    expect(defaultReminder({ date: null, timeMin: null })).toBeNull();
  });

  it('offers what fits the note', () => {
    expect(reminderChoices({ date: '2026-12-30', timeMin: 480 })).toEqual([...NOTE_REMINDERS]);
    expect(reminderChoices({ date: '2026-12-30', timeMin: null })).toEqual([0, 1440]);
    expect(reminderChoices({ date: null, timeMin: null })).toEqual([]);
  });

  it('counts back from the note, across midnight and the year', () => {
    expect(reminderAt(at('2026-12-30', 480, 0))).toEqual({ date: '2026-12-30', minute: 480 });
    expect(reminderAt(at('2026-12-30', 480, 30))).toEqual({ date: '2026-12-30', minute: 450 });
    expect(reminderAt(at('2026-12-30', 480, 1440))).toEqual({ date: '2026-12-29', minute: 480 });
    expect(reminderAt(at('2027-01-01', 0, 10))).toEqual({ date: '2026-12-31', minute: 1430 });
    expect(reminderAt(at('2027-01-01', 0, 0))).toEqual({ date: '2027-01-01', minute: 0 });
  });

  it('reminds a note without a time at 08:00', () => {
    expect(NOTE_DAY_REMINDER_MIN).toBe(480);
    expect(reminderAt(at('2026-12-30', null, 0))).toEqual({ date: '2026-12-30', minute: 480 });
    expect(reminderAt(at('2026-12-30', null, 1440))).toEqual({ date: '2026-12-29', minute: 480 });
  });

  it('has none without a day or a choice', () => {
    expect(reminderAt(at(null, null, 0))).toBeNull();
    expect(reminderAt(at('2026-12-30', 480, null))).toBeNull();
  });

  it('follows the database when the moment has passed', () => {
    // Today 14:20, an hour before is over: at the time of the note.
    expect(reminderAt(at('2026-12-29', 860, 60), NOW)).toEqual({ date: '2026-12-29', minute: 860 });
    // Tomorrow 08:00, a day before is over: tomorrow 08:00.
    expect(reminderAt(at('2026-12-30', null, 1440), NOW)).toEqual({ date: '2026-12-30', minute: 480 });
    expect(reminderAt(at('2026-12-30', 480, 30), NOW)).toEqual({ date: '2026-12-30', minute: 450 });
    // Everything has passed, or it is exactly now.
    expect(reminderAt(at('2026-12-29', 480, 0), NOW)).toBeNull();
    expect(reminderAt(at('2026-12-29', null, 0), NOW)).toBeNull();
    expect(reminderAt(at('2026-12-29', 840, 0), NOW)).toBeNull();
  });
});
