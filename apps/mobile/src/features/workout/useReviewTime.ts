/**
 * Times of the running session in the review before saving (WRK-46, boards 65c and 65d): the moment
 * "Kết thúc" was pressed, the question after a long silence, and the start and end that "Lưu" sends.
 */
import { workout } from '@aurafit/core';
import { useState } from 'react';

import { currentTrainingRules } from '@/features/appConfig/api';

import type { ReviewWindows, SessionWindow } from './pastLog';
import { useWorkoutStore } from './store';
import { tickedSetTimes } from './summary';

export type ReviewChoice = 'suggested' | 'pressed' | 'custom';

export interface ReviewTime extends ReviewWindows {
  /** When "Kết thúc" was pressed: the moment this review opened. */
  pressedAt: string;
  question: workout.EndQuestion | null;
  /** Null: nothing was asked and nothing changed. */
  choice: ReviewChoice | null;
  /** Completion time of every ticked set, oldest first. */
  setTimes: string[];
  choose: (choice: 'suggested' | 'pressed') => void;
  /** Start and end picked on the wheels. */
  setWindow: (window: SessionWindow) => void;
}

/** Null when this session is not running on this device. */
export function useReviewTime(sessionId: string | undefined): ReviewTime | null {
  const active = useWorkoutStore((s) => (sessionId && s.active?.id === sessionId ? s.active : null));
  const [{ pressedAt, rules }] = useState(() => ({ pressedAt: new Date().toISOString(), rules: currentTrainingRules() }));
  const [picked, setPicked] = useState<{ choice: ReviewChoice; window?: SessionWindow } | null>(null);
  if (!active) return null;

  const { startedAt } = active;
  const setTimes = tickedSetTimes(active);
  const question = rules.remind ? workout.endQuestion({ setTimes, startedAt, pressedAt, remindAfterMin: rules.remindAfterMin }) : null;
  const choice = picked?.choice ?? (question ? 'suggested' : null);
  const base = { startedAt, endedAt: pressedAt };
  const suggested = question ? { startedAt, endedAt: question.suggestedEnd } : base;
  return {
    pressedAt,
    base,
    window: picked?.window ?? (choice === 'suggested' ? suggested : base),
    question,
    choice,
    setTimes,
    choose: (next) => setPicked({ choice: next }),
    setWindow: (window) => setPicked({ choice: 'custom', window }),
  };
}
