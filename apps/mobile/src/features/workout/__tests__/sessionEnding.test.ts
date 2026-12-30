/** Ending a session against an in-memory server (WRK-26): which rows change when it was over there already. */
import { useCloseStaleSession, useFinishWorkoutSession } from '../api';
import type { ReviewWindows } from '../pastLog';
import type { DraftSet } from '../sessionLogic';
import type { SessionEnd } from '../sessionReconcile';
import { useWorkoutStore, type ActiveSession } from '../store';

type Row = Record<string, unknown>;
type Status = SessionEnd['status'];

const mockDb: Record<string, Row[]> = {};
let mockInsertError: Row | null = null;

function mockFrom(table: string) {
  const rows = (mockDb[table] ??= []);
  const where: [string, unknown][] = [];
  let write: { row: Row; insert: boolean } | null = null;
  const embed = (row: Row): Row => {
    if (table !== 'workout_sessions') return row;
    const planned = mockDb.planned_sessions!.find((p) => p.id === row.planned_session_id);
    return {
      ...row,
      set_logs: mockDb.set_logs!.filter((s) => s.session_id === row.id),
      planned_sessions: planned && { ...planned, programs: { ...mockDb.programs![0], planned_sessions: mockDb.planned_sessions } },
    };
  };
  const run = (): { data: Row[]; error: Row | null } => {
    if (write?.insert) {
      if (mockInsertError) return { data: [], error: mockInsertError };
      const row = { id: `${table}-${rows.length + 1}`, ...write.row };
      rows.push(row);
      return { data: [row], error: null };
    }
    const hit = rows.filter((r) => where.every(([column, value]) => r[column] === value));
    if (write) for (const r of hit) Object.assign(r, write.row);
    return { data: hit.map(embed), error: null };
  };
  const one = async () => {
    const { data, error } = run();
    return { data: data[0] ?? null, error };
  };
  const query = {
    select: () => query,
    insert: (row: Row) => ((write = { row, insert: true }), query),
    update: (row: Row) => ((write = { row, insert: false }), query),
    eq: (column: string, value: unknown) => (where.push([column, value]), query),
    single: one,
    maybeSingle: one,
    then: (resolve: (r: ReturnType<typeof run>) => void) => resolve(run()),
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
  useMutation: (options: unknown) => options,
  useQueryClient: () => ({ ensureQueryData: ({ queryFn }: { queryFn: () => unknown }) => queryFn() }),
}));

const ID = '00000000-0000-4000-8000-000000000001';
const START = '2026-12-28T11:00:00.772464+00:00';
const at = (min: number) => new Date(Date.parse('2026-12-28T11:00:00.000Z') + min * 60_000).toISOString();
const NOW = at(600);

const set = (min: number, logId: string | null): DraftSet => ({
  loadKg: 60,
  reps: 8,
  rir: 2,
  done: true,
  completedAt: at(min),
  logId,
  addedLoadKg: null,
  side: 'both',
  bands: null,
});

/** The running session on the device, and the same session on the server with `saved` sets. */
function given(input: { sets: DraftSet[]; saved: number[]; server: { status: string; ended_at: string | null }; pointer?: number }) {
  const active: ActiveSession = {
    id: ID,
    local: false,
    title: 'Upper A',
    startedAt: START,
    programId: 'p1',
    plannedSessionId: 'plan-a',
    rotationIndex: 0,
    rotationCount: 2,
    profileKind: 'gym',
    inventory: undefined,
    exercises: [
      { key: 'k', slug: 'bench-press', mainSlug: 'bench-press', sets: input.sets, repMin: 8, repMax: 10, targetRir: 2, restSec: 120, backupSlug: null, note: null },
    ],
    currentIndex: 0,
  };
  useWorkoutStore.setState({ active, finished: [] });
  mockInsertError = null;
  mockDb.exercises = [{ id: 'e1', slug: 'bench-press' }];
  mockDb.workout_sessions = [{ id: ID, started_at: START, planned_session_id: 'plan-a', ...input.server }];
  mockDb.set_logs = input.saved.map((m, i) => ({ id: `s${i}`, session_id: ID, completed_at: at(m) }));
  mockDb.planned_sessions = [
    { id: 'plan-a', rotation_index: 0 },
    { id: 'plan-b', rotation_index: 1 },
  ];
  mockDb.programs = [{ id: 'p1', status: 'active', schedule_mode: 'rotation', next_rotation_index: input.pointer ?? 0 }];
}

const session = () => mockDb.workout_sessions![0]!;
const pointer = () => mockDb.programs![0]!.next_rotation_index;
/** `useMutation` is mocked to return its options: this is the function it would run. */
const mutationFn = <I, O>(hook: () => unknown) => (hook() as { mutationFn: (input: I) => Promise<O> }).mutationFn;
const finish = (status: Status = 'completed') =>
  mutationFn<{ status: Status; endedAt: string }, SessionEnd>(useFinishWorkoutSession)({ status, endedAt: NOW });
/** Saved from the review: it ran from START to NOW, the user keeps minute `from` to `to`. */
const finishAs = (to: number, from?: number) => {
  const window = { startedAt: from === undefined ? START : at(from), endedAt: at(to) };
  return mutationFn<{ status: Status; endedAt: string; review: ReviewWindows }, SessionEnd>(useFinishWorkoutSession)({
    status: 'completed',
    endedAt: window.endedAt,
    review: { base: { startedAt: START, endedAt: NOW }, window },
  });
};
const setTimes = () => mockDb.set_logs!.map((s) => s.completed_at);
const closeStale = (status: Status = 'completed') =>
  mutationFn<{ sessionId: string; status: Status }, void>(useCloseStaleSession)({ sessionId: ID, status });

describe('saving the running session', () => {
  it('ends an open session and moves the rotation on', async () => {
    given({ sets: [set(5, 'a')], saved: [5], server: { status: 'in_progress', ended_at: null } });
    await expect(finish()).resolves.toEqual({ status: 'completed', endedAt: NOW, by: 'device' });
    expect(session()).toMatchObject({ status: 'completed', ended_at: NOW });
    expect(pointer()).toBe(1);
  });

  it('changes nothing when the server completed it first', async () => {
    given({ sets: [set(5, 'a'), set(40, 'b')], saved: [5, 40], server: { status: 'completed', ended_at: at(40) }, pointer: 1 });
    await expect(finish()).resolves.toEqual({ status: 'completed', endedAt: at(40), by: 'server' });
    await expect(finish('cancelled')).resolves.toEqual({ status: 'completed', endedAt: at(40), by: 'server' });
    expect(session()).toMatchObject({ status: 'completed', ended_at: at(40) });
    expect(pointer()).toBe(1);
  });

  it('sends the sets that never arrived, each once', async () => {
    // The row of the second set is there: only its answer got lost.
    given({ sets: [set(5, 'a'), set(20, null), set(40, null)], saved: [5, 20], server: { status: 'in_progress', ended_at: null } });
    await finish();
    expect(mockDb.set_logs!.map((s) => s.completed_at)).toEqual([at(5), at(20), at(40)]);
    expect(session()).toMatchObject({ status: 'completed', ended_at: NOW });
  });

  it('completes a session the server cancelled because its sets were only on the device', async () => {
    given({ sets: [set(5, null), set(40, null)], saved: [], server: { status: 'cancelled', ended_at: START } });
    await expect(finish()).resolves.toEqual({ status: 'completed', endedAt: at(40), by: 'extended' });
    expect(session()).toMatchObject({ status: 'completed', ended_at: at(40) });
    expect(mockDb.set_logs).toHaveLength(2);
    expect(pointer()).toBe(1);
  });

  it('does not move the rotation twice when the end only moves to a later set', async () => {
    given({ sets: [set(5, 'a'), set(240, null)], saved: [5], server: { status: 'completed', ended_at: at(5) }, pointer: 1 });
    await expect(finish()).resolves.toMatchObject({ endedAt: at(240), by: 'extended' });
    expect(pointer()).toBe(1);
  });

  it('fails without ending anything when a set cannot be sent', async () => {
    given({ sets: [set(5, null)], saved: [], server: { status: 'in_progress', ended_at: null } });
    mockInsertError = { message: 'TypeError: Failed to fetch', code: '' };
    await expect(finish()).rejects.toBeTruthy();
    expect(session()).toMatchObject({ status: 'in_progress', ended_at: null });
    // Refused by the database: nothing to wait for, the device keeps its copy.
    mockInsertError = { message: 'violates check constraint', code: '23514' };
    await expect(finish()).resolves.toMatchObject({ status: 'completed', by: 'device' });
  });

  it('saves the end the user confirmed, the silence as it was, and moves only the late sets', async () => {
    given({ sets: [set(5, 'a'), set(74, 'b'), set(591, 'c'), set(592, null)], saved: [5, 74, 591], server: { status: 'in_progress', ended_at: null } });
    await expect(finishAs(110)).resolves.toEqual({ status: 'completed', endedAt: at(110), by: 'device' });
    expect(session()).toMatchObject({ status: 'completed', started_at: START, ended_at: at(110), idle_gap_min: 517 });
    expect(session()).not.toHaveProperty('logged_later');
    expect(setTimes()).toEqual([at(5), at(74), new Date(Date.parse(at(110)) - 1).toISOString(), at(110)]);
    expect(pointer()).toBe(1);
  });

  it('saves a corrected start too', async () => {
    given({ sets: [set(5, 'a'), set(40, 'b')], saved: [5, 40], server: { status: 'in_progress', ended_at: null } });
    await finishAs(60, 30);
    expect(session()).toMatchObject({ started_at: at(30), ended_at: at(60), logged_later: true });
    expect(setTimes()).toEqual([at(30), at(40)]);
  });

  it('does not save a set twice when its answer got lost and its time was corrected', async () => {
    given({ sets: [set(5, 'a'), set(591, null)], saved: [5, 591], server: { status: 'in_progress', ended_at: null } });
    await finishAs(20);
    // Second try after a failure: the row now has another time than the device.
    mockDb.workout_sessions![0]!.status = 'in_progress';
    await finishAs(20);
    expect(setTimes()).toEqual([at(5), at(20)]);
  });

  it('keeps the corrected times when the server had ended the session in the meantime', async () => {
    given({ sets: [set(5, 'a'), set(591, 'b')], saved: [5, 591], server: { status: 'completed', ended_at: at(591) }, pointer: 1 });
    await expect(finishAs(20)).resolves.toMatchObject({ endedAt: at(20), by: 'extended' });
    expect(session()).toMatchObject({ status: 'completed', ended_at: at(20) });
    expect(setTimes()).toEqual([at(5), at(20)]);
    expect(pointer()).toBe(1);
  });

  it('finishes the second try when the answer of the first one got lost', async () => {
    given({ sets: [set(5, 'a')], saved: [5], server: { status: 'completed', ended_at: NOW } });
    await expect(finish()).resolves.toEqual({ status: 'completed', endedAt: NOW, by: 'device' });
    expect(pointer()).toBe(1);
  });
});

describe('closing a forgotten session by hand', () => {
  it('ends it at its last set, keeps it in the finished list and moves the rotation on', async () => {
    given({ sets: [set(5, 'a'), set(40, null)], saved: [5], server: { status: 'in_progress', ended_at: null } });
    await closeStale();
    expect(session()).toMatchObject({ status: 'completed', ended_at: at(40), idle_gap_min: expect.any(Number) });
    expect(pointer()).toBe(1);
    expect(useWorkoutStore.getState()).toMatchObject({ active: null, finished: [{ id: ID, endedAt: at(40) }] });
  });

  it('leaves the rotation alone when the program is past that session', async () => {
    given({ sets: [set(5, 'a')], saved: [5], server: { status: 'in_progress', ended_at: null }, pointer: 1 });
    await closeStale();
    expect(pointer()).toBe(1);
  });

  it('cancels without touching the rotation or the finished list', async () => {
    given({ sets: [], saved: [], server: { status: 'in_progress', ended_at: null } });
    await closeStale('cancelled');
    expect(session()).toMatchObject({ status: 'cancelled', ended_at: START });
    expect(pointer()).toBe(0);
    expect(useWorkoutStore.getState()).toMatchObject({ active: null, finished: [] });
  });
});
