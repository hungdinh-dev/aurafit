/** A cancelled workout keeps its sets on the server; no reader of the sets may count them. */
import { useExerciseHistory, usePriorBests, useRecentSetLogs } from '../api';

type Row = Record<string, unknown>;

const HOUR = 3_600_000;
const hoursAgo = (h: number) => new Date(Date.now() - h * HOUR).toISOString();
const set = (sessionId: string, loadKg: number, completedAt: string): Row => ({
  id: `set-${sessionId}`,
  user_id: 'u1',
  session_id: sessionId,
  exercise_id: 'e1',
  set_no: 1,
  load_kg: loadKg,
  reps: 5,
  is_warmup: false,
  completed_at: completedAt,
  side: 'both',
});

const mockTables: Record<string, Row[]> = {
  exercises: [{ id: 'e1', slug: 'bench-press' }],
  personal_records: [],
  workout_sessions: [
    { id: 'done', status: 'completed' },
    { id: 'cancelled', status: 'cancelled' },
    { id: 'running', status: 'in_progress' },
  ],
  set_logs: [set('done', 60, hoursAgo(48)), set('cancelled', 200, hoursAgo(24)), set('running', 62.5, hoursAgo(1))],
};

/** Reads like PostgREST: a filter on a joined table only drops rows when the join is \`!inner\`. */
function mockFrom(table: string) {
  let rows = mockTables[table]!;
  let inner = false;
  const where = (column: string, test: (value: string) => boolean) => {
    const [name, field] = column.split('.') as [string, string | undefined];
    if (!field) rows = rows.filter((r) => test(r[name] as string));
    else if (inner) rows = rows.filter((r) => test(mockTables[name]!.find((s) => s.id === r.session_id)![field] as string));
    return query;
  };
  const query = {
    select: (columns: string) => {
      inner = columns.includes('workout_sessions!inner(');
      return query;
    },
    eq: (column: string, value: string) => where(column, (v) => v === value),
    neq: (column: string, value: string) => where(column, (v) => v !== value),
    in: (column: string, values: string[]) => where(column, (v) => values.includes(v)),
    gte: (column: string, value: string) => where(column, (v) => v >= value),
    lt: (column: string, value: string) => where(column, (v) => v < value),
    order: () => query,
    range: () => query,
    limit: () => query,
    then: (resolve: (r: { data: Row[]; error: null }) => void) => resolve({ data: rows, error: null }),
  };
  return query;
}

jest.mock('@/lib/auth', () => ({ useAuth: () => ({ user: { id: 'u1' } }) }));
jest.mock('@/lib/supabase', () => ({
  isSupabaseConfigured: true,
  assertSupabase: () => undefined,
  supabase: { from: (table: string) => mockFrom(table) },
}));
jest.mock('@tanstack/react-query', () => ({
  ...jest.requireActual<object>('@tanstack/react-query'),
  useQuery: (options: unknown) => options,
  useQueryClient: () => ({ ensureQueryData: ({ queryFn }: { queryFn: () => unknown }) => queryFn() }),
}));

/** `useQuery` is mocked to return its options: this is what the hook would load. */
const load = <A extends unknown[], T>(hook: (...args: A) => { data: T | undefined }, ...args: A) =>
  (hook(...args) as unknown as { queryFn: () => Promise<T> }).queryFn();

describe('sets of a cancelled workout', () => {
  it('are left out of the recent sets (recovery, volume, 30 days, strength row); the running workout stays', async () => {
    const sets = await load(useRecentSetLogs, 8);
    expect(sets.map((s) => s.sessionId)).toEqual(['done', 'running']);
  });

  it('are left out of the exercise history', async () => {
    const { logs, entries } = await load(useExerciseHistory, 'bench-press');
    expect(logs.map((s) => s.sessionId)).toEqual(['done', 'running']);
    expect(entries.map((e) => e.sessionId)).toEqual(['done', 'running']);
  });

  it('are no earlier best: the next workout can still set a record', async () => {
    const bests = await load(usePriorBests, ['bench-press'], hoursAgo(2));
    expect(bests['bench-press']?.max_load).toBe(60);
  });
});
