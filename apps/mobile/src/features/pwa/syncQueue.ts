/**
 * Offline sync queue (screen 39 · PWA-02), pure part.
 *
 * TanStack Query already IS the queue: with the default `networkMode: 'online'` a mutation started
 * while `onlineManager` says offline is paused before its `mutationFn` runs, and the QueryClient
 * resumes every paused mutation when the connection comes back. This module turns the mutation
 * cache into what the banner shows: how many changes wait, the progress of the batch being sent
 * after reconnecting, and each change's state.
 *
 * Limits: the queue lives in memory – closing or reloading the tab drops changes that have not been
 * sent (the banner says so, and the page asks before unloading). Labels come from an optional
 * `meta: { sync: 'meal' }` on a mutation; without it a change is just "Thay đổi".
 */

export const SYNC_KINDS = ['change', 'meal', 'water', 'workout', 'task', 'weight', 'settings'] as const;
export type SyncKind = (typeof SYNC_KINDS)[number];

export type SyncItemState = 'waiting' | 'sending' | 'done' | 'failed';

/** What we read from a TanStack `Mutation` (see `useSyncQueue`). */
export type MutationSnapshot = {
  id: number;
  status: 'idle' | 'pending' | 'success' | 'error';
  isPaused: boolean;
  /** Epoch ms when `mutate()` was called (0 when unknown). */
  submittedAt: number;
  /** `mutation.options.meta` – only `sync` is read. */
  meta?: Record<string, unknown> | undefined;
};

export type SyncItem = { id: number; state: SyncItemState; submittedAt: number; kind: SyncKind };

export function syncKindOf(meta: Record<string, unknown> | undefined): SyncKind {
  const kind = meta?.sync;
  return typeof kind === 'string' && (SYNC_KINDS as readonly string[]).includes(kind) ? (kind as SyncKind) : 'change';
}

export function toSyncItem(m: MutationSnapshot): SyncItem | null {
  let state: SyncItemState;
  if (m.status === 'pending') state = m.isPaused ? 'waiting' : 'sending';
  else if (m.status === 'success') state = 'done';
  else if (m.status === 'error') state = 'failed';
  else return null;
  return { id: m.id, state, submittedAt: m.submittedAt, kind: syncKindOf(m.meta) };
}

/** Changes that cannot be lost by a reload right now (paused or in flight). */
export function unsentCount(items: readonly SyncItem[]): number {
  return items.filter((i) => i.state === 'waiting' || i.state === 'sending').length;
}

// ---------------------------------------------------------------------------------------------
// Banner state: offline → syncing (k / n) → synced / failed → hidden.
// ---------------------------------------------------------------------------------------------

export type SyncPhase = 'idle' | 'offline' | 'syncing' | 'synced' | 'failed';

export type SyncTracker = {
  /** Ids of the changes that waited for the network (the batch the progress bar counts). */
  batch: readonly number[];
  phase: SyncPhase;
};

export const INITIAL_SYNC: SyncTracker = { batch: [], phase: 'idle' };

export type SyncView = {
  phase: SyncPhase;
  /** Changes of the batch, in submit order (missing from the cache = sent and garbage-collected). */
  items: SyncItem[];
  total: number;
  /** Settled (sent or failed). */
  settled: number;
  waiting: number;
  failed: number;
};

/**
 * Next tracker state. `online` = TanStack's `onlineManager.isOnline()`; `items` = every mutation in
 * the cache (`toSyncItem`). While offline, every paused change joins the batch; once online the
 * batch is followed until each change has settled, then the phase becomes `synced` or `failed`
 * (the component hides `synced` after a moment and keeps `failed` until dismissed).
 */
export function reduceSync(prev: SyncTracker, online: boolean, items: readonly SyncItem[]): SyncTracker {
  const byId = new Map(items.map((i) => [i.id, i]));
  const waitingIds = items.filter((i) => i.state === 'waiting').map((i) => i.id);
  const settledPhase = prev.phase === 'synced' || prev.phase === 'failed' || prev.phase === 'idle';

  if (!online) {
    // A new offline period starts a new batch; otherwise keep adding to the current one.
    const base = settledPhase ? [] : prev.batch;
    const batch = union(base, waitingIds);
    return same(prev, batch, 'offline') ? prev : { batch, phase: 'offline' };
  }

  // Online. Paused changes can still exist for a moment (resume is async) – they belong to the
  // batch. After a finished batch, new waiting changes start a new one.
  let batch: readonly number[];
  if (settledPhase) batch = waitingIds.length > 0 ? waitingIds : prev.batch;
  else batch = union(prev.batch, waitingIds);
  if (batch.length === 0) return prev.phase === 'idle' && prev.batch.length === 0 ? prev : INITIAL_SYNC;

  const open = batch.some((id) => {
    const s = byId.get(id)?.state;
    return s === 'waiting' || s === 'sending';
  });
  let phase: SyncPhase;
  if (open) phase = 'syncing';
  else if (prev.phase === 'offline' || prev.phase === 'syncing') {
    phase = batch.some((id) => byId.get(id)?.state === 'failed') ? 'failed' : 'synced';
  } else phase = prev.phase;
  return same(prev, batch, phase) ? prev : { batch, phase };
}

export function syncView(tracker: SyncTracker, items: readonly SyncItem[]): SyncView {
  const byId = new Map(items.map((i) => [i.id, i]));
  const batchItems = tracker.batch.map(
    (id): SyncItem => byId.get(id) ?? { id, state: 'done', submittedAt: 0, kind: 'change' }
  );
  const count = (s: SyncItemState) => batchItems.filter((i) => i.state === s).length;
  const failed = count('failed');
  return {
    phase: tracker.phase,
    items: batchItems,
    total: batchItems.length,
    settled: count('done') + failed,
    waiting: count('waiting'),
    failed,
  };
}

/** "Bỏ qua" on a failed batch → banner hidden until the next change waits. */
export function dismissSync(): SyncTracker {
  return INITIAL_SYNC;
}

function union(a: readonly number[], b: readonly number[]): number[] {
  if (b.every((x) => a.includes(x))) return a as number[];
  return [...a, ...b.filter((x) => !a.includes(x))];
}

/** Same phase and ids → callers get `prev` back, so a React state update is a no-op. */
function same(prev: SyncTracker, batch: readonly number[], phase: SyncPhase): boolean {
  return prev.phase === phase && prev.batch.length === batch.length && prev.batch.every((id, i) => batch[i] === id);
}
