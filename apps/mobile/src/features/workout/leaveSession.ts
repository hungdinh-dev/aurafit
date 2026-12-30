import { create } from 'zustand';

import './idlePush'; // moves and removes the "still running" push with the session
import type { SessionEnd } from './sessionReconcile';
import { useWorkoutStore, type ActiveSession } from './store';
import { finishedFromActive } from './summary';

/** End time of a workout that ended by itself, while the notice about it shows (SessionEndSync). */
export const useEndedNotice = create<{ endedAt: string | null }>(() => ({ endedAt: null }));

/** The running session leaves this device; a completed one stays in the finished list with its end time. */
export function leaveSession(session: ActiveSession, end: SessionEnd): void {
  const state = useWorkoutStore.getState();
  if (end.status === 'completed') {
    state.recordFinished(finishedFromActive(session, end.endedAt));
    if (end.by === 'server') useEndedNotice.setState({ endedAt: end.endedAt });
  }
  state.end();
}
