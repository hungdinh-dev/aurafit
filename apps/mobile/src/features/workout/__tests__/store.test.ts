import type { workout } from '@aurafit/core';
import type { StateStorage } from 'zustand/middleware';

import {
  FINISHED_MAX,
  LOCAL_HISTORY_DAYS,
  LOCAL_HISTORY_MAX,
  WORKOUT_STORE_KEY,
  WORKOUT_STORE_VERSION,
  createWorkoutStore,
  kindForDay,
  type ActiveSession,
  type FinishedSession,
} from '../store';

function memoryStorage(initial: Record<string, string> = {}) {
  const map = new Map(Object.entries(initial));
  const storage: StateStorage = {
    getItem: (k) => map.get(k) ?? null,
    setItem: (k, v) => {
      map.set(k, v);
    },
    removeItem: (k) => {
      map.delete(k);
    },
  };
  return { map, storage };
}

const stored = (state: unknown, version = WORKOUT_STORE_VERSION) => ({ [WORKOUT_STORE_KEY]: JSON.stringify({ state, version }) });

function session(over: Partial<ActiveSession> = {}): ActiveSession {
  const set = (done: boolean) => ({
    loadKg: 60,
    reps: 8,
    rir: done ? 2 : null,
    done,
    completedAt: done ? '2026-12-10T08:05:00.000Z' : null,
    logId: null,
    addedLoadKg: null,
    side: 'both' as const,
    bands: null,
  });
  return {
    id: 'local-abc',
    local: true,
    title: 'Push A',
    startedAt: '2026-12-10T08:00:00.000Z',
    programId: null,
    plannedSessionId: null,
    rotationIndex: null,
    rotationCount: null,
    profileKind: 'gym',
    inventory: { plates_kg: [20, 10, 5] },
    exercises: [
      {
        key: 'bench-1',
        slug: 'bench-press',
        mainSlug: 'bench-press',
        sets: [set(true), set(false)],
        repMin: 6,
        repMax: 10,
        targetRir: 2,
        restSec: 120,
        backupSlug: null,
        note: null,
      },
    ],
    currentIndex: 0,
    ...over,
  };
}

const setLog = (completedAt: string): workout.SetLog => ({ exerciseSlug: 'bench-press', loadKg: 60, reps: 8, completedAt });

describe('workout store persistence (A7)', () => {
  it('restores the running session and its rest timer after a reload', () => {
    const { storage } = memoryStorage();
    const first = createWorkoutStore(storage);
    first.getState().begin(session());
    first.getState().updateExercise(0, (e) => ({ ...e, sets: e.sets.map((s) => ({ ...s, done: true })) }));
    first.getState().setCurrent(0);
    const rest = { endsAt: Date.now() + 90_000, durationSec: 90, notificationId: 'n-1', exerciseIndex: 0, setIndex: 1 };
    first.getState().setRest(rest);
    first.getState().setProfileKind('home');

    const reloaded = createWorkoutStore(storage);
    expect(reloaded.persist.hasHydrated()).toBe(true);
    expect(reloaded.getState().active).toEqual(first.getState().active);
    expect(reloaded.getState().active?.exercises[0]?.sets.every((s) => s.done)).toBe(true);
    expect(reloaded.getState().rest).toEqual(rest);
    expect(reloaded.getState().profileKind).toBe('home');
  });

  it('keeps transient state in memory only', () => {
    const { map, storage } = memoryStorage();
    const first = createWorkoutStore(storage);
    first.getState().setLighter(true);
    first.getState().begin(session());

    const raw = JSON.parse(map.get(WORKOUT_STORE_KEY)!) as { state: Record<string, unknown>; version: number };
    expect(raw.version).toBe(WORKOUT_STORE_VERSION);
    expect(Object.keys(raw.state).sort()).toEqual(['active', 'finished', 'localHistory', 'localInventory', 'profileKind', 'rest', 'shortDate', 'todayKind']);
    expect(createWorkoutStore(storage).getState().lighter).toBe(false);
  });

  it('forgets the session once it ends', () => {
    const { storage } = memoryStorage();
    const first = createWorkoutStore(storage);
    first.getState().begin(session());
    first.getState().end();
    expect(createWorkoutStore(storage).getState().active).toBeNull();
  });

  it('drops a rest that ended while the app was closed', () => {
    const { storage } = memoryStorage(
      stored({ active: session(), rest: { endsAt: Date.now() - 5_000, durationSec: 60, notificationId: null, exerciseIndex: 0, setIndex: 1 } })
    );
    const store = createWorkoutStore(storage);
    expect(store.getState().active?.id).toBe('local-abc');
    expect(store.getState().rest).toBeNull();
  });

  it('starts clean from corrupt or foreign data without throwing', () => {
    const corrupt = createWorkoutStore(memoryStorage({ [WORKOUT_STORE_KEY]: '{not json' }).storage);
    expect(corrupt.getState().active).toBeNull();
    expect(corrupt.getState().profileKind).toBe('gym');

    const foreign = createWorkoutStore(
      memoryStorage(stored({ active: { id: 42 }, rest: 'soon', profileKind: 'moon', localHistory: 'x', localInventory: [] })).storage
    );
    expect(foreign.getState().active).toBeNull();
    expect(foreign.getState().rest).toBeNull();
    expect(foreign.getState().profileKind).toBe('gym');
    expect(foreign.getState().localHistory).toEqual([]);
    expect(foreign.getState().localInventory).toEqual({});
    // Actions still work after a failed restore.
    foreign.getState().begin(session());
    expect(foreign.getState().active?.id).toBe('local-abc');
  });

  it('runs older stored versions through migrate', () => {
    const store = createWorkoutStore(memoryStorage(stored({ active: session({ id: 'srv-1', local: false }), profileKind: 'bodyweight' }, 0)).storage);
    expect(store.getState().active?.id).toBe('srv-1');
  });

  it('bounds the preview history it stores', () => {
    const { storage } = memoryStorage();
    const first = createWorkoutStore(storage);
    const old = new Date(Date.now() - (LOCAL_HISTORY_DAYS + 1) * 86_400_000).toISOString();
    const recent = new Date(Date.now() - 86_400_000).toISOString();
    first.getState().pushLocalHistory([setLog(old), ...Array.from({ length: LOCAL_HISTORY_MAX + 20 }, () => setLog(recent))]);
    first.getState().setLocalInventory('home', { plates_kg: [5, 2.5] });

    const reloaded = createWorkoutStore(storage).getState();
    expect(reloaded.localHistory).toHaveLength(LOCAL_HISTORY_MAX);
    expect(reloaded.localHistory.every((s) => s.completedAt === recent)).toBe(true);
    expect(reloaded.localInventory.home).toEqual({ plates_kg: [5, 2.5] });
  });
});

describe('workout store – summary (screen 65)', () => {
  const finished = (id: string, endedAt: string, over: Partial<FinishedSession> = {}): FinishedSession => ({
    id,
    local: true,
    title: 'Push A',
    startedAt: new Date(Date.parse(endedAt) - 3_000_000).toISOString(),
    endedAt,
    plannedSessionId: null,
    profileKind: 'gym',
    exercises: [{ slug: 'bench-press', plannedSets: 2, sets: [setLog(endedAt)] }],
    rpe: null,
    note: null,
    ...over,
  });

  it('keeps the RPE / note typed on the summary with the running session across a reload', () => {
    const { storage } = memoryStorage();
    const first = createWorkoutStore(storage);
    first.getState().begin(session());
    first.getState().setReflection({ rpe: 8 });
    first.getState().setReflection({ note: 'tired' });
    expect(createWorkoutStore(storage).getState().active).toMatchObject({ rpe: 8, note: 'tired' });
  });

  it('records finished sessions for the summary and restores them after a reload', () => {
    const { storage } = memoryStorage();
    const first = createWorkoutStore(storage);
    const endedAt = new Date().toISOString();
    first.getState().recordFinished(finished('local-1', endedAt));
    first.getState().updateFinished('local-1', { rpe: 7, note: 'good' });
    expect(createWorkoutStore(storage).getState().finished[0]).toMatchObject({ rpe: 7, note: 'good' });

    // Saving the same session again replaces its record.
    first.getState().recordFinished(finished('local-1', endedAt, { title: 'Push A (again)' }));
    const reloaded = createWorkoutStore(storage).getState();
    expect(reloaded.finished).toHaveLength(1);
    expect(reloaded.finished[0]).toMatchObject({ id: 'local-1', title: 'Push A (again)' });
  });

  it('bounds the finished list by age and count, newest kept', () => {
    const { storage } = memoryStorage();
    const store = createWorkoutStore(storage);
    store.getState().recordFinished(finished('old', new Date(Date.now() - (LOCAL_HISTORY_DAYS + 1) * 86_400_000).toISOString()));
    for (let i = 0; i < FINISHED_MAX + 3; i++) {
      store.getState().recordFinished(finished(`s-${i}`, new Date(Date.now() - (20 - i) * 60_000).toISOString()));
    }
    const ids = createWorkoutStore(storage).getState().finished.map((f) => f.id);
    expect(ids).toHaveLength(FINISHED_MAX);
    expect(ids).not.toContain('old');
    expect(ids.at(-1)).toBe(`s-${FINISHED_MAX + 2}`);
  });

  it('drops corrupt finished entries and fills missing fields', () => {
    const endedAt = new Date().toISOString();
    const { rpe: _rpe, note: _note, plannedSessionId: _p, ...partial } = finished('ok', endedAt);
    const store = createWorkoutStore(
      memoryStorage(stored({ finished: [partial, { id: 'bad' }, finished('bad-sets', endedAt, { exercises: [{ slug: 'x', plannedSets: 1, sets: [{}] }] } as never)] })).storage
    );
    expect(store.getState().finished).toEqual([{ ...partial, rpe: null, note: null, plannedSessionId: null }]);
  });

  it('upgrades a version-1 store (no finished list)', () => {
    const store = createWorkoutStore(memoryStorage(stored({ active: session(), profileKind: 'home' }, 1)).storage);
    expect(store.getState().finished).toEqual([]);
    expect(store.getState().active?.id).toBe('local-abc');
  });
});

describe('place for one day (T1c)', () => {
  it('puts the default back to the gym once (version 5), then keeps what the user sets', () => {
    const today = { date: '2027-01-02', kind: 'home' };
    const older = createWorkoutStore(memoryStorage(stored({ profileKind: 'bodyweight', todayKind: today }, 4)).storage);
    expect(older.getState().profileKind).toBe('gym');
    expect(older.getState().todayKind).toEqual(today);
    const current = createWorkoutStore(memoryStorage(stored({ profileKind: 'home' })).storage);
    expect(current.getState().profileKind).toBe('home');
  });

  it('uses the one-day choice only on its date and drops it when set back to the default', () => {
    const { storage, map } = memoryStorage();
    const store = createWorkoutStore(storage);
    expect(kindForDay(store.getState(), '2026-12-19')).toBe('gym');
    store.getState().setTodayKind('2026-12-19', 'home');
    expect(kindForDay(store.getState(), '2026-12-19')).toBe('home');
    expect(kindForDay(store.getState(), '2026-12-20')).toBe('gym');
    expect(JSON.parse(map.get(WORKOUT_STORE_KEY)!).state.todayKind).toEqual({ date: '2026-12-19', kind: 'home' });
    store.getState().setTodayKind('2026-12-19', 'gym');
    expect(store.getState().todayKind).toBeNull();
  });

  it('restores a stored choice and ignores a broken one', () => {
    const ok = createWorkoutStore(memoryStorage(stored({ todayKind: { date: '2026-12-19', kind: 'bodyweight' } })).storage);
    expect(ok.getState().todayKind).toEqual({ date: '2026-12-19', kind: 'bodyweight' });
    const bad = createWorkoutStore(memoryStorage(stored({ todayKind: { date: 5, kind: 'pool' } })).storage);
    expect(bad.getState().todayKind).toBeNull();
  });
});

describe('20-minute version for one day (HLT-02)', () => {
  it('is kept for its date across a reload and can be taken back', () => {
    const { storage } = memoryStorage();
    const store = createWorkoutStore(storage);
    expect(store.getState().shortDate).toBeNull();
    store.getState().setShort('2026-12-19', true);
    expect(createWorkoutStore(storage).getState().shortDate).toBe('2026-12-19');
    store.getState().setShort('2026-12-19', false);
    expect(createWorkoutStore(storage).getState().shortDate).toBeNull();
  });

  it('holds one date: a new day replaces it, taking back another day changes nothing', () => {
    const store = createWorkoutStore(memoryStorage().storage);
    store.getState().setShort('2026-12-19', true);
    store.getState().setShort('2026-12-20', false);
    expect(store.getState().shortDate).toBe('2026-12-19');
    store.getState().setShort('2026-12-20', true);
    expect(store.getState().shortDate).toBe('2026-12-20');
  });

  it('stays when a session ends: a cancelled session starts again in the short version', () => {
    const store = createWorkoutStore(memoryStorage().storage);
    store.getState().setShort('2026-12-19', true);
    store.getState().begin(session());
    store.getState().end();
    expect(store.getState().shortDate).toBe('2026-12-19');
  });

  it('upgrades a version-3 store and ignores a broken value', () => {
    const older = createWorkoutStore(memoryStorage(stored({ active: session(), profileKind: 'home', finished: [] }, 3)).storage);
    expect(older.getState().shortDate).toBeNull();
    expect(older.getState().active?.id).toBe('local-abc');
    const broken = createWorkoutStore(memoryStorage(stored({ shortDate: { date: '2026-12-19' } })).storage);
    expect(broken.getState().shortDate).toBeNull();
  });
});
