import { useMutationState } from '@tanstack/react-query';
import { useCallback, useState } from 'react';

import {
  INITIAL_SYNC,
  reduceSync,
  syncView,
  toSyncItem,
  type MutationSnapshot,
  type SyncItem,
  type SyncTracker,
  type SyncView,
} from './syncQueue';

/** Every mutation in the cache as a sync item (structurally shared → stable while nothing changes). */
function useSyncItems(): SyncItem[] {
  const snapshots = useMutationState<MutationSnapshot>({
    select: (m) => ({
      id: m.mutationId,
      status: m.state.status,
      isPaused: m.state.isPaused,
      submittedAt: m.state.submittedAt,
      meta: m.options.meta,
    }),
  });
  return snapshots.map(toSyncItem).filter((i): i is SyncItem => i != null);
}

/**
 * Sync queue for the offline / syncing banner (screen 39): the batch of changes that waited for the
 * network and how far sending it got. `dismiss` hides a finished batch.
 */
export function useSyncQueue(online: boolean): { view: SyncView; dismiss: () => void } {
  const items = useSyncItems();
  const [state, setState] = useState<{ signature: string; tracker: SyncTracker }>({ signature: '', tracker: INITIAL_SYNC });
  const signature = `${online ? 1 : 0}|${items.map((i) => `${i.id}:${i.state}`).join(',')}`;

  // Derived from the previous render's tracker (React's "adjust state while rendering" pattern).
  let tracker = state.tracker;
  if (state.signature !== signature) {
    tracker = reduceSync(state.tracker, online, items);
    setState({ signature, tracker });
  }

  const dismiss = useCallback(() => setState((s) => ({ ...s, tracker: INITIAL_SYNC })), []);
  return { view: syncView(tracker, items), dismiss };
}

/** Changes not sent yet (paused offline or in flight) – a reload would drop them. */
export function useUnsentCount(): number {
  return useMutationState({ filters: { status: 'pending' }, select: (m) => m.mutationId }).length;
}
