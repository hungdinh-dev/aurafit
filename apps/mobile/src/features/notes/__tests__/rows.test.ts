import { newNotes, noteFromRow, rowOfNote, stableIds, updateOfNote, type Note, type NoteFields, type NoteRow } from '../rows';

const ROW: NoteRow = {
  id: 'a',
  title: 'Đón con',
  due_date: '2026-12-29',
  due_time: '17:30:00',
  remind_before_min: 10,
  done_at: null,
  created_at: '2026-12-28T09:00:00+00:00',
};
const NOTE: Note = {
  id: 'a',
  title: 'Đón con',
  date: '2026-12-29',
  timeMin: 17 * 60 + 30,
  remindBeforeMin: 10,
  doneAt: null,
  createdAt: '2026-12-28T09:00:00+00:00',
};

describe('noteFromRow', () => {
  it('reads the clock of the database as minutes', () => {
    expect(noteFromRow(ROW)).toEqual(NOTE);
    expect(noteFromRow({ ...ROW, due_time: '00:00:00' }).timeMin).toBe(0);
  });

  it('keeps what is empty empty', () => {
    const row = { ...ROW, due_date: null, due_time: null, remind_before_min: null, done_at: '2026-12-29T10:00:00+00:00' };
    expect(noteFromRow(row)).toEqual({ ...NOTE, date: null, timeMin: null, remindBeforeMin: null, doneAt: '2026-12-29T10:00:00+00:00' });
  });

  it('reads "at the time" as a reminder and drops minutes the app does not offer', () => {
    expect(noteFromRow({ ...ROW, remind_before_min: 0 }).remindBeforeMin).toBe(0);
    expect(noteFromRow({ ...ROW, remind_before_min: 45 }).remindBeforeMin).toBeNull();
  });
});

describe('rowOfNote', () => {
  it('writes what noteFromRow reads', () => {
    const row = rowOfNote(NOTE);
    expect(row).toEqual({ ...ROW, due_time: '17:30' });
    expect(noteFromRow(row as NoteRow)).toEqual(NOTE);
  });

  it('keeps the id, the tick and the age, so undo brings the same note back', () => {
    const done: Note = { ...NOTE, doneAt: '2026-12-29T10:00:00.000Z' };
    expect(rowOfNote(done)).toMatchObject({ id: 'a', done_at: '2026-12-29T10:00:00.000Z', created_at: NOTE.createdAt });
  });
});

describe('updateOfNote', () => {
  const fields: NoteFields = { title: '  Đi chợ ', date: '2026-12-30', timeMin: 8 * 60 + 5, remindBeforeMin: 0 };

  it('sends only what the user can change, with a trimmed title', () => {
    expect(updateOfNote(fields)).toEqual({ title: 'Đi chợ', due_date: '2026-12-30', due_time: '08:05', remind_before_min: 0 });
  });

  it('has no time and no reminder without a day', () => {
    expect(updateOfNote({ ...fields, date: null })).toEqual({ title: 'Đi chợ', due_date: null, due_time: null, remind_before_min: null });
  });

  it('can remind on a day without a time', () => {
    expect(updateOfNote({ ...fields, timeMin: null, remindBeforeMin: 1440 })).toMatchObject({ due_time: null, remind_before_min: 1440 });
  });
});

describe('stableIds', () => {
  it('gives a note that is sent again the same id, and two equal notes their own', () => {
    let n = 0;
    const idOf = stableIds(() => `n${n++}`);
    const milk: NoteFields = { title: 'mua sữa', date: null, timeMin: null, remindBeforeMin: null };
    const again = { ...milk };
    expect([idOf(milk), idOf(again), idOf(milk), idOf(again)]).toEqual(['n0', 'n1', 'n0', 'n1']);
  });
});

describe('newNotes', () => {
  const at = new Date('2026-12-29T07:00:00.000Z');
  const plain = (title: string): NoteFields => ({ title, date: null, timeMin: null, remindBeforeMin: null });

  it('makes the first line the newest, so a pasted list keeps its order', () => {
    let id = 0;
    const list = newNotes([plain('trứng'), plain('sữa'), plain('chuối')], at, () => `n${id++}`);
    expect(list.map((n) => [n.id, n.title])).toEqual([
      ['n0', 'trứng'],
      ['n1', 'sữa'],
      ['n2', 'chuối'],
    ]);
    expect(list.map((n) => n.createdAt)).toEqual(['2026-12-29T07:00:00.000Z', '2026-12-29T06:59:59.999Z', '2026-12-29T06:59:59.998Z']);
    expect(list.every((n) => n.doneAt === null)).toBe(true);
  });

  it('keeps the day, the time and the reminder of each line', () => {
    const [note] = newNotes([{ title: 'Họp', date: '2026-12-30', timeMin: 480, remindBeforeMin: 0 }], at, () => 'n');
    expect(note).toEqual({ id: 'n', title: 'Họp', date: '2026-12-30', timeMin: 480, remindBeforeMin: 0, doneAt: null, createdAt: at.toISOString() });
    expect(newNotes([], at, () => 'n')).toEqual([]);
  });
});
