import { DONE_ROWS, NEW_VISIT, cardView, isLate, pageView, type Visit } from '../groups';
import type { Note } from '../rows';

/** Tuesday 29 December 2026, 14:00. */
const NOW = { today: '2026-12-29', nowMin: 14 * 60 };
/** Noon, so the day is the same in every time zone the tests may run in. */
const at = (day: string, seconds = 0) => new Date(Date.parse(`${day}T12:00:00.000`) + seconds * 1000).toISOString();

let nextId = 0;
beforeEach(() => {
  nextId = 0;
});
function note(title: string, fields: Partial<Note> = {}): Note {
  // Later calls are older, like a list that comes newest first.
  return { id: `n${nextId}`, title, date: null, timeMin: null, remindBeforeMin: null, doneAt: null, createdAt: at('2026-12-28', -nextId++), ...fields };
}
const titles = (list: readonly Note[]) => list.map((n) => n.title);
const visit = (ticked: Note[], addedAt: number | null = null): Visit => ({ ticked: new Set(ticked.map((n) => n.id)), addedAt });

describe('cardView', () => {
  const late = () => note('Gọi phòng khám', { date: '2026-12-28' });
  const today = () => note('Đón con', { date: NOW.today, timeMin: 17 * 60 + 30 });
  const later = () => note('Đi chợ', { date: '2026-12-30', timeMin: 480 });

  it('shows three: late, today, then without a day', () => {
    const { rows, sub } = cardView([note('Mua sữa'), note('Mua gạo'), today(), late(), later()], NOW, NEW_VISIT);
    expect(titles(rows)).toEqual(['Gọi phòng khám', 'Đón con', 'Mua sữa']);
    expect(sub).toEqual({ key: 'left', count: 4 });
  });

  it('keeps a ticked row in its place and lets the next one come up under it', () => {
    const list = [note('Mua sữa'), note('Mua gạo'), note('Mua rau'), note('Mua cá')];
    const ticked: Note = { ...list[1]!, doneAt: at(NOW.today) };
    const { rows, sub } = cardView([list[0]!, ticked, list[2]!, list[3]!], NOW, visit([ticked]));
    expect(titles(rows)).toEqual(['Mua sữa', 'Mua gạo', 'Mua rau', 'Mua cá']);
    expect(sub).toEqual({ key: 'left', count: 3 });
    expect(titles(cardView([list[0]!, ticked, list[2]!, list[3]!], NOW, NEW_VISIT).rows)).toEqual(['Mua sữa', 'Mua rau', 'Mua cá']);
  });

  it('shows the note just added on top when it would not be on the card', () => {
    const added = { ...later(), createdAt: at(NOW.today, 5) };
    const list = [added, today()];
    expect(titles(cardView(list, NOW, visit([], Date.parse(at(NOW.today, 5)))).rows)).toEqual(['Đi chợ', 'Đón con']);
    expect(titles(cardView(list, NOW, NEW_VISIT).rows)).toEqual(['Đón con']);
    // Ticked at once: it stays too.
    const done = { ...added, doneAt: at(NOW.today, 9) };
    expect(titles(cardView([done, today()], NOW, visit([done], Date.parse(at(NOW.today, 5)))).rows)).toEqual(['Đi chợ', 'Đón con']);
  });

  it('does not show it twice, and shows only the last one', () => {
    const first = { ...later(), title: 'Một', createdAt: at(NOW.today, 5) };
    const second = { ...later(), title: 'Hai', createdAt: at(NOW.today, 6) };
    const plain = { ...note('Ba'), createdAt: at(NOW.today, 7) };
    const since = visit([], Date.parse(at(NOW.today, 5)));
    expect(titles(cardView([second, first], NOW, since).rows)).toEqual(['Hai']);
    expect(titles(cardView([plain, second, first], NOW, since).rows)).toEqual(['Ba']);
  });

  it('says what is left, what comes later, or that all is done', () => {
    expect(cardView([], NOW, NEW_VISIT).sub).toBeNull();
    expect(cardView([later(), later()], NOW, NEW_VISIT).sub).toEqual({ key: 'later', count: 2 });
    expect(cardView([note('Xong', { doneAt: at(NOW.today) })], NOW, NEW_VISIT)).toEqual({ rows: [], sub: { key: 'allDone' } });
    expect(cardView([note('Tuần trước', { doneAt: at('2026-12-22') })], NOW, NEW_VISIT).sub).toBeNull();
  });
});

describe('pageView', () => {
  it('puts the notes into their groups, in order, and leaves empty groups out', () => {
    const list = [
      note('Hỏi lịch nghỉ'),
      note('Trả sách', { date: NOW.today }),
      note('Đón con', { date: NOW.today, timeMin: 1050 }),
      note('Khám răng', { date: '2027-01-04', timeMin: 870 }),
      note('Đi chợ', { date: '2026-12-30', timeMin: 480 }),
    ];
    const { groups, done, doneCount } = pageView(list, NOW, new Set());
    expect(groups.map((g) => [g.key, titles(g.notes)])).toEqual([
      ['today', ['Đón con', 'Trả sách']],
      ['upcoming', ['Đi chợ', 'Khám răng']],
      ['someday', ['Hỏi lịch nghỉ']],
    ]);
    expect([done, doneCount]).toEqual([[], 0]);
  });

  it('keeps a row ticked in this visit where it was', () => {
    const list = [note('Một'), note('Hai'), note('Ba')];
    const ticked: Note = { ...list[1]!, doneAt: at(NOW.today) };
    const now = [list[0]!, ticked, list[2]!];
    expect(pageView(now, NOW, new Set([ticked.id])).groups).toEqual([{ key: 'someday', notes: now }]);
    const after = pageView(now, NOW, new Set());
    expect(titles(after.groups[0]!.notes)).toEqual(['Một', 'Ba']);
    expect([titles(after.done), after.doneCount]).toEqual([['Hai'], 1]);
  });

  it('shows the last ones done first and counts them all', () => {
    const list = Array.from({ length: DONE_ROWS + 5 }, (_, i) => note(`Việc ${i}`, { doneAt: at('2026-12-20', i) }));
    const { done, doneCount } = pageView(list, NOW, new Set());
    expect(done[0]!.title).toBe(`Việc ${DONE_ROWS + 4}`);
    expect([done.length, doneCount]).toEqual([DONE_ROWS, DONE_ROWS + 5]);
  });

  it('does not change the list it was given', () => {
    const list = [note('Sau', { date: '2027-01-04' }), note('Trước', { date: '2026-12-30' })];
    pageView(list, NOW, new Set());
    expect(titles(list)).toEqual(['Sau', 'Trước']);
  });
});

it('is late only while it is open', () => {
  const late = note('Gọi', { date: '2026-12-28' });
  expect(isLate(late, NOW)).toBe(true);
  expect(isLate({ ...late, doneAt: at(NOW.today) }, NOW)).toBe(false);
  expect(isLate(note('Họp', { date: NOW.today, timeMin: 13 * 60 + 30 }), NOW)).toBe(false);
});
