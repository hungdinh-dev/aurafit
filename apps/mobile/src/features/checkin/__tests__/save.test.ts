/** The check-in against an in-memory table: one row per part and day, and only what the user confirmed. */
import type { CheckinEntry } from '../form';
import { savePlan, useSaveCheckin, type SaveResult } from '../save';

type Row = Record<string, unknown>;

const mockRows: Row[] = [];
/** Types the server refuses. */
const mockRefused = new Set<string>();
const mockInvalidate = jest.fn(() => Promise.resolve());

function mockFrom() {
  const where: [string, unknown][] = [];
  let write: { row: Row; insert: boolean } | null = null;
  let newestFirst = false;
  const run = (): { data: Row[] | null; error: Row | null } => {
    if (write?.insert) {
      if (mockRefused.has(write.row.type as string)) return { data: null, error: { code: '23514' } };
      mockRows.push({ id: `new-${mockRows.length + 1}`, created_at: '2027-01-04T01:00:00Z', source_id: null, ...write.row });
      return { data: null, error: null };
    }
    const hit = mockRows.filter((r) => where.every(([column, value]) => (r[column] ?? null) === value));
    if (write) for (const r of hit) Object.assign(r, write.row);
    if (newestFirst) hit.sort((a, b) => String(b.created_at).localeCompare(String(a.created_at)));
    return { data: hit, error: null };
  };
  const query = {
    select: () => query,
    insert: (row: Row) => ((write = { row, insert: true }), query),
    update: (row: Row) => ((write = { row, insert: false }), query),
    eq: (column: string, value: unknown) => (where.push([column, value]), query),
    is: (column: string, value: unknown) => (where.push([column, value]), query),
    order: () => ((newestFirst = true), query),
    limit: () => query,
    then: (resolve: (r: ReturnType<typeof run>) => void) => resolve(run()),
  };
  return query;
}

jest.mock('@/lib/auth', () => ({ useAuth: () => ({ user: { id: 'u1' } }) }));
jest.mock('@/lib/locale', () => ({ ...jest.requireActual<object>('@/lib/locale'), deviceTimeZone: () => 'Asia/Ho_Chi_Minh' }));
jest.mock('@/lib/supabase', () => ({
  isSupabaseConfigured: true,
  assertSupabase: () => undefined,
  supabase: { from: () => mockFrom() },
}));
jest.mock('@tanstack/react-query', () => ({
  ...jest.requireActual<object>('@tanstack/react-query'),
  useMutation: (options: unknown) => options,
  useQueryClient: () => ({ invalidateQueries: mockInvalidate }),
}));

const DAY = '2027-01-04';
/** 6:40 in Vietnam. */
const NOW = new Date('2027-01-03T23:40:00.000Z');
const NIGHT = { bedMin: 23 * 60 + 20, wakeMin: 6 * 60 + 30 };

/** `useMutation` is mocked to return its options: this is the function it would run. */
const mutationFn = <I, O>(hook: () => unknown) => (hook() as { mutationFn: (input: I) => Promise<O> }).mutationFn;
const save = (entry: CheckinEntry) =>
  mutationFn<{ day: string; now: Date; entry: CheckinEntry }, SaveResult>(useSaveCheckin)({ day: DAY, now: NOW, entry });
const row = (over: Row): Row => ({ user_id: 'u1', source: 'manual', source_id: null, local_date: DAY, created_at: '2027-01-04T00:10:00Z', metadata: {}, ...over });
const given = (...rows: Row[]) => {
  mockRows.splice(0, mockRows.length, ...rows);
  mockRefused.clear();
  mockInvalidate.mockClear();
};

describe('savePlan', () => {
  const plan = (entry: CheckinEntry) => savePlan(entry, { day: DAY, now: NOW, timeZone: 'Asia/Ho_Chi_Minh' });

  it('has nothing for what was not confirmed', () => {
    expect(plan({})).toEqual([]);
    expect(plan({ feeling: 4 }).map((r) => r.part)).toEqual(['feeling']);
  });

  it('writes the columns of the weight, sleep and measure forms', () => {
    expect(plan({ weightKg: 68.74, sleep: NIGHT, feeling: 4 })).toEqual([
      { part: 'weight', type: 'weight', values: { value: 68.7, start_at: NOW.toISOString(), end_at: null }, added: { unit: 'kg', metadata: {} } },
      {
        part: 'sleep',
        type: 'sleep_session',
        // 23:20 on 3/1 to 6:30 on 4/1 in Vietnam (UTC+7).
        values: { value: 430, start_at: '2027-01-03T16:20:00.000Z', end_at: '2027-01-03T23:30:00.000Z' },
        added: { unit: 'min', metadata: { quality: null } },
      },
      { part: 'feeling', type: 'feeling', values: { value: 4, start_at: NOW.toISOString(), end_at: null }, added: { unit: 'score', metadata: {} } },
    ]);
  });
});

describe('useSaveCheckin', () => {
  it('adds one row per part, on the day of waking up', async () => {
    given();
    await expect(save({ weightKg: 68.7, sleep: NIGHT, feeling: 4 })).resolves.toEqual({ saved: ['weight', 'sleep', 'feeling'], failed: [] });
    expect(mockRows.map((r) => [r.type, r.value, r.local_date, r.source])).toEqual([
      ['weight', 68.7, DAY, 'manual'],
      ['sleep_session', 430, DAY, 'manual'],
      ['feeling', 4, DAY, 'manual'],
    ]);
    expect(mockInvalidate).toHaveBeenCalledTimes(1);
  });

  it('saving again changes the same row', async () => {
    given();
    await save({ weightKg: 68.7 });
    await save({ weightKg: 68.5 });
    expect(mockRows.map((r) => r.value)).toEqual([68.5]);
  });

  it('changes the newest entry of today and keeps how well the user slept', async () => {
    given(
      row({ id: 'old', type: 'sleep_session', value: 400, created_at: '2027-01-04T00:10:00Z', metadata: { quality: 2 } }),
      row({ id: 'newest', type: 'sleep_session', value: 410, created_at: '2027-01-04T00:20:00Z', metadata: { quality: 4 } }),
      row({ id: 'yesterday', type: 'sleep_session', value: 420, local_date: '2027-01-03' }),
    );
    await save({ sleep: NIGHT });
    expect(mockRows.map((r) => [r.id, r.value])).toEqual([['old', 400], ['newest', 430], ['yesterday', 420]]);
    expect(mockRows[1]!.metadata).toEqual({ quality: 4 });
  });

  it('leaves the numbers of a device and of a body report alone', async () => {
    given(row({ id: 'watch', type: 'weight', value: 69, source: 'apple_health' }), row({ id: 'report', type: 'weight', value: 69.2, source_id: 'inbody-1' }));
    await save({ weightKg: 68.7 });
    expect(mockRows.map((r) => r.value)).toEqual([69, 69.2, 68.7]);
  });

  it('says which part failed and keeps the others', async () => {
    given();
    mockRefused.add('feeling');
    await expect(save({ weightKg: 68.7, feeling: 4 })).resolves.toEqual({ saved: ['weight'], failed: ['feeling'] });
    expect(mockRows).toHaveLength(1);
    expect(mockInvalidate).toHaveBeenCalledTimes(1);
  });

  it('refreshes nothing when nothing was saved', async () => {
    given();
    mockRefused.add('feeling');
    await expect(save({ feeling: 4 })).resolves.toEqual({ saved: [], failed: ['feeling'] });
    expect(mockInvalidate).not.toHaveBeenCalled();
  });
});
