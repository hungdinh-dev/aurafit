import { useWorkoutStore } from '@/features/workout/store';
import { queryClient } from '@/lib/queryClient';

import type { BusyState } from './updateLogic';

/**
 * Mutations not settled yet – paused offline or in flight. A page reload drops them.
 * Going to Google (`LEAVES_PAGE` in lib/auth.ts) is not a change to lose: leaving is what it does.
 */
export function unsentChangeCount(): number {
  return queryClient
    .getMutationCache()
    .getAll()
    .filter((m) => m.state.status === 'pending' && m.meta?.leavesPage !== true).length;
}

function isTyping(): boolean {
  if (typeof document === 'undefined') return false;
  const el = document.activeElement as (Element & { isContentEditable?: boolean }) | null;
  if (!el) return false;
  return el.tagName === 'INPUT' || el.tagName === 'TEXTAREA' || el.tagName === 'SELECT' || el.isContentEditable === true;
}

/** What a reload would interrupt right now (see updateLogic.ts). */
export function getBusyState(): BusyState {
  return {
    typing: isTyping(),
    workout: useWorkoutStore.getState().active != null,
    unsent: unsentChangeCount(),
  };
}
