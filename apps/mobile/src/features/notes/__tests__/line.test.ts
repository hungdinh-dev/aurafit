import { notes } from '@aurafit/core';

import { en, vi } from '@/i18n/resources';

import { EMPTY_LINE, NO_SKIP, cleared, isCut, putBack, readNotes, withUnsaved } from '../line';

/** Tuesday 29 December 2026, 14:20. */
const NOW = { today: '2026-12-29', nowMin: 14 * 60 + 20 };
const TOMORROW = '2026-12-30';
const plain = (title: string) => ({ title, date: null, timeMin: null, remindBeforeMin: null });

describe('a typed line', () => {
  it('becomes a note with a reminder at its time', () => {
    expect(readNotes('8h mai đi chợ', NOW)).toEqual([{ title: 'đi chợ', date: TOMORROW, timeMin: 480, remindBeforeMin: 0 }]);
  });

  it('is not reminded without a time', () => {
    expect(readNotes('Thứ 7 gửi xe', NOW)).toEqual([{ title: 'gửi xe', date: '2027-01-02', timeMin: null, remindBeforeMin: null }]);
    expect(readNotes('Mua sữa chua, chuối', NOW)).toEqual([plain('Mua sữa chua, chuối')]);
  });

  it('is nothing when it is empty', () => {
    expect(readNotes('   ', NOW)).toEqual([]);
  });
});

describe('taking a part back with ×', () => {
  const noDate = { date: true, time: false };
  const noTime = { date: false, time: true };

  it('keeps every word when the day goes, and the time goes with it', () => {
    expect(readNotes('8h mai đi chợ', NOW, noDate)).toEqual([plain('8h mai đi chợ')]);
    expect(readNotes('mai gọi mẹ', NOW, noDate)).toEqual([plain('mai gọi mẹ')]);
  });

  it('puts the words of the time back and keeps the day', () => {
    const dated = (title: string, date: string) => ({ title, date, timeMin: null, remindBeforeMin: null });
    expect(readNotes('8h mai đi chợ', NOW, noTime)).toEqual([dated('8h đi chợ', TOMORROW)]);
    expect(readNotes('mai đón con lúc 17h30', NOW, noTime)).toEqual([dated('đón con lúc 17h30', TOMORROW)]);
    expect(readNotes('call mom tomorrow at 5pm', NOW, noTime)).toEqual([dated('call mom at 5pm', TOMORROW)]);
    expect(readNotes('mai 8h', NOW, noTime)).toEqual([dated('8h', TOMORROW)]);
  });

  it('also drops a day that was only meant by the time', () => {
    expect(readNotes('19h30 đón con', NOW)).toMatchObject([{ date: NOW.today, timeMin: 1170 }]);
    expect(readNotes('19h30 đón con', NOW, noTime)).toEqual([plain('19h30 đón con')]);
  });

  it('does not take "$&" in a note for a pattern', () => {
    expect(readNotes('mai 8h trả $& cho An', NOW, noTime)[0]?.title).toBe('8h trả $& cho An');
  });
});

describe('a line the server refused', () => {
  const sent = { text: '8h mai đi chợ', skip: { date: false, time: true } };
  const [note] = readNotes(sent.text, NOW, sent.skip);

  it('goes back into the empty field as it was typed', () => {
    expect(putBack(EMPTY_LINE, sent, note!)).toEqual({ ...sent, isBack: true, unsaved: [] });
  });

  it('never takes the place of another line', () => {
    const typing = { ...EMPTY_LINE, text: 'mua sữa' };
    expect(putBack(typing, sent, note!)).toEqual({ ...typing, unsaved: [note] });
    // Two refused one after the other: the first is in the field, the second is kept beside it.
    const second = { text: 'mua sữa', skip: NO_SKIP };
    const [milk] = readNotes(second.text, NOW);
    expect(putBack(putBack(EMPTY_LINE, sent, note!), second, milk!)).toEqual({ ...sent, isBack: true, unsaved: [milk] });
  });

  it('stays kept while other lines are added', () => {
    const line = withUnsaved(withUnsaved({ ...EMPTY_LINE, text: 'mua sữa' }, [note!]), [plain('trứng')]);
    expect(cleared(line)).toEqual({ ...EMPTY_LINE, unsaved: [note, plain('trứng')] });
  });
});

describe('a pasted list', () => {
  it('is one note per line, each read on its own', () => {
    expect(readNotes('- trứng\n- sữa chua\n\n8h mai đi chợ', NOW)).toEqual([
      plain('trứng'),
      plain('sữa chua'),
      { title: 'đi chợ', date: TOMORROW, timeMin: 480, remindBeforeMin: 0 },
    ]);
  });

  it('is not changed by what was taken back in the line before it', () => {
    expect(readNotes('8h mai đi chợ\nsữa', NOW, { date: true, time: true })[0]).toMatchObject({ date: TOMORROW, timeMin: 480 });
  });

  it('knows when it was longer than the app takes at once', () => {
    const lines = (n: number) => Array.from({ length: n }, (_, i) => `món ${i + 1}`).join('\n');
    const taken = readNotes(lines(40), NOW, NO_SKIP).length;
    expect(taken).toBeLessThan(40);
    expect(isCut(lines(40), taken)).toBe(true);
    expect(isCut(`${lines(3)}\n\n \n`, 3)).toBe(false);
  });
});

describe.each([
  ['vi', vi.notes],
  ['en', en.notes],
] as const)('the examples of the app (%s)', (_, texts) => {
  it('are read the way they promise', () => {
    const { one, two, three } = texts.page.examples;
    expect(notes.parseNote(one, NOW)).toMatchObject({ date: TOMORROW, timeMin: 480 });
    expect(notes.parseNote(two, NOW)).toMatchObject({ title: two, date: null, timeMin: null });
    expect(notes.parseNote(three, NOW)).toMatchObject({ date: '2027-01-02', timeMin: null });
    for (const hint of [texts.input.hint, texts.input.hintShort]) {
      const example = hint.replace(/^.*(?:ví dụ:|e\.g\.)/i, '');
      expect(notes.parseNote(example, NOW)).toMatchObject({ date: TOMORROW, timeMin: 480 });
    }
  });
});
