import type { coach } from '@aurafit/core';
import { create } from 'zustand';

import type { MeetingStep, NextWeekChoice } from './model';

/**
 * Answers of the open meeting that are not on the server yet: closing the page and coming back goes
 * on where it was. One meeting at a time; another week or another account starts empty.
 */
export type MeetingDraft = {
  step: MeetingStep;
  choice: NextWeekChoice | null;
  /** The one task picked after a thin week. */
  thin: coach.WeeklyTaskCode | null;
  /** Kept with its pattern: after more days are logged the meeting may show another one. */
  finding: { code: coach.WeekFindingCode; answer: 'yes' | 'no' } | null;
};

type State = { key: string | null; draft: MeetingDraft };

const EMPTY: MeetingDraft = { step: 1, choice: null, thin: null, finding: null };

export const useMeetingStore = create<State>(() => ({ key: null, draft: EMPTY }));

export const draftOf = (state: State, key: string): MeetingDraft => (state.key === key ? state.draft : EMPTY);

export function updateDraft(key: string, patch: Partial<MeetingDraft>): void {
  useMeetingStore.setState((s) => ({ key, draft: { ...draftOf(s, key), ...patch } }));
}

export function clearDraft(): void {
  useMeetingStore.setState({ key: null, draft: EMPTY });
}

/** Key of a meeting: the account and the Monday of its week. */
export const draftKey = (userId: string, weekStart: string): string => `${userId}:${weekStart}`;
