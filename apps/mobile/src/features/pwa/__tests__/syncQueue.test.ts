import { isNetworkError } from '../connectivity';
import {
  INITIAL_SYNC,
  reduceSync,
  syncKindOf,
  syncView,
  toSyncItem,
  unsentCount,
  type SyncItem,
  type SyncItemState,
  type SyncTracker,
} from '../syncQueue';

const item = (id: number, state: SyncItemState, kind: SyncItem['kind'] = 'change'): SyncItem => ({
  id,
  state,
  submittedAt: 1000 + id,
  kind,
});

describe('toSyncItem', () => {
  it('maps mutation status to the item state', () => {
    const m = { id: 1, submittedAt: 5, meta: { sync: 'meal' } };
    expect(toSyncItem({ ...m, status: 'pending', isPaused: true })).toEqual({ id: 1, state: 'waiting', submittedAt: 5, kind: 'meal' });
    expect(toSyncItem({ ...m, status: 'pending', isPaused: false })?.state).toBe('sending');
    expect(toSyncItem({ ...m, status: 'success', isPaused: false })?.state).toBe('done');
    expect(toSyncItem({ ...m, status: 'error', isPaused: false })?.state).toBe('failed');
    expect(toSyncItem({ ...m, status: 'idle', isPaused: false })).toBeNull();
  });
  it('falls back to a generic label', () => {
    expect(syncKindOf(undefined)).toBe('change');
    expect(syncKindOf({ sync: 'nope' })).toBe('change');
    expect(syncKindOf({ sync: 'water' })).toBe('water');
  });
  it('counts unsent changes', () => {
    expect(unsentCount([item(1, 'waiting'), item(2, 'sending'), item(3, 'done'), item(4, 'failed')])).toBe(2);
  });
});

describe('reduceSync', () => {
  it('stays idle while online with nothing paused (normal online saves are not shown)', () => {
    expect(reduceSync(INITIAL_SYNC, true, [item(1, 'sending'), item(2, 'done')])).toBe(INITIAL_SYNC);
  });

  it('offline → syncing k/N → synced', () => {
    let s: SyncTracker = reduceSync(INITIAL_SYNC, false, []);
    expect(s).toEqual({ batch: [], phase: 'offline' });

    s = reduceSync(s, false, [item(1, 'waiting'), item(2, 'waiting')]);
    expect(s).toEqual({ batch: [1, 2], phase: 'offline' });
    s = reduceSync(s, false, [item(1, 'waiting'), item(2, 'waiting'), item(3, 'waiting')]);
    expect(s.batch).toEqual([1, 2, 3]);

    // Reconnected: TanStack resumes the paused mutations one by one.
    let items = [item(1, 'sending'), item(2, 'waiting'), item(3, 'waiting')];
    s = reduceSync(s, true, items);
    expect(s.phase).toBe('syncing');
    expect(syncView(s, items)).toMatchObject({ total: 3, settled: 0, waiting: 2 });

    items = [item(1, 'done'), item(2, 'done'), item(3, 'sending')];
    s = reduceSync(s, true, items);
    expect(syncView(s, items)).toMatchObject({ phase: 'syncing', total: 3, settled: 2 });

    items = [item(1, 'done'), item(2, 'done'), item(3, 'done')];
    s = reduceSync(s, true, items);
    expect(s.phase).toBe('synced');
    // Stable once settled (no render loop).
    expect(reduceSync(s, true, items)).toBe(s);
  });

  it('ends in failed when a change of the batch failed', () => {
    let s = reduceSync(INITIAL_SYNC, false, [item(1, 'waiting'), item(2, 'waiting')]);
    s = reduceSync(s, true, [item(1, 'failed'), item(2, 'done')]);
    expect(s.phase).toBe('failed');
    expect(syncView(s, [item(1, 'failed'), item(2, 'done')])).toMatchObject({ failed: 1, settled: 2 });
  });

  it('going back online with nothing waiting hides the banner', () => {
    const s = reduceSync(INITIAL_SYNC, false, []);
    expect(reduceSync(s, true, [])).toBe(INITIAL_SYNC);
  });

  it('a new offline period starts a new batch', () => {
    const synced: SyncTracker = { batch: [1, 2], phase: 'synced' };
    expect(reduceSync(synced, false, [item(1, 'done'), item(7, 'waiting')])).toEqual({ batch: [7], phase: 'offline' });
  });

  it('a finished batch does not merge with later paused changes', () => {
    const failed: SyncTracker = { batch: [1], phase: 'failed' };
    const s = reduceSync(failed, true, [item(1, 'failed'), item(5, 'waiting')]);
    expect(s).toEqual({ batch: [5], phase: 'syncing' });
  });

  it('keeps synced / failed until dismissed', () => {
    const failed: SyncTracker = { batch: [1], phase: 'failed' };
    expect(reduceSync(failed, true, [item(1, 'failed')])).toBe(failed);
  });

  it('treats changes gone from the cache as sent', () => {
    const s: SyncTracker = { batch: [1, 2], phase: 'syncing' };
    const next = reduceSync(s, true, [item(2, 'done')]);
    expect(next.phase).toBe('synced');
    expect(syncView(next, [item(2, 'done')])).toMatchObject({ total: 2, settled: 2 });
  });

  it('returns the same object when nothing changed', () => {
    const s = reduceSync(INITIAL_SYNC, false, [item(1, 'waiting')]);
    expect(reduceSync(s, false, [item(1, 'waiting')])).toBe(s);
  });
});

describe('isNetworkError', () => {
  it('recognises fetch failures of each browser and supabase wrappers', () => {
    expect(isNetworkError(new TypeError('Failed to fetch'))).toBe(true);
    expect(isNetworkError(new TypeError('NetworkError when attempting to fetch resource.'))).toBe(true);
    expect(isNetworkError(new TypeError('Load failed'))).toBe(true);
    expect(isNetworkError({ message: 'TypeError: Failed to fetch', details: '', code: '' })).toBe(true);
    expect(isNetworkError(Object.assign(new Error('x'), { name: 'FunctionsFetchError' }))).toBe(true);
    expect(isNetworkError(Object.assign(new Error('x'), { name: 'AuthRetryableFetchError' }))).toBe(true);
    expect(isNetworkError(new Error('wrapped', { cause: new TypeError('Failed to fetch') }))).toBe(true);
  });
  it('ignores server and app errors', () => {
    expect(isNetworkError(new Error('JWT expired'))).toBe(false);
    expect(isNetworkError({ message: 'duplicate key value', code: '23505' })).toBe(false);
    expect(isNetworkError(null)).toBe(false);
    expect(isNetworkError(42)).toBe(false);
  });
});
