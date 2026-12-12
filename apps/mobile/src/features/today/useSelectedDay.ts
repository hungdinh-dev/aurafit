import type { time } from '@aurafit/core';
import { create } from 'zustand';

import { localToday } from '@/features/coach/lib/clock';
import { useMyProfile } from '@/features/profile/api';

import { resolveSelectedDay } from './dates';

type LocalDate = time.LocalDate;

type SelectedDayState = {
  /** The day picked on Today / in the date picker; `null` = today. */
  picked: LocalDate | null;
  /** The local date on which it was picked – a new day falls back to today. */
  pickedOn: LocalDate | null;
  select: (day: LocalDate, today: LocalDate) => void;
  reset: () => void;
};

/**
 * The day Today shows (PRG-05 §6 `useSelectedDay`). Session state only: the app opens on today, and
 * a day picked yesterday is ignored once the date changes. Stats sets it to open Today on a day (FR-10).
 */
export const useSelectedDayStore = create<SelectedDayState>((set) => ({
  picked: null,
  pickedOn: null,
  select: (day, today) => set(day === today ? { picked: null, pickedOn: null } : { picked: day, pickedOn: today }),
  reset: () => set({ picked: null, pickedOn: null }),
}));

/** First day the user can open (BR-7): the local date the account was created, `null` while unknown. */
export function useAccountStart(): LocalDate | null {
  const profile = useMyProfile();
  const created = profile.data?.created_at;
  if (!created) return null;
  const at = new Date(created);
  return Number.isNaN(at.getTime()) ? null : localToday(at);
}

export interface SelectedDay {
  day: LocalDate;
  today: LocalDate;
  isToday: boolean;
  /** Account start (BR-7), `null` while unknown. */
  minDay: LocalDate | null;
  select: (day: LocalDate) => void;
  goToday: () => void;
}

export function useSelectedDay(): SelectedDay {
  const today = localToday();
  const minDay = useAccountStart();
  const picked = useSelectedDayStore((s) => s.picked);
  const pickedOn = useSelectedDayStore((s) => s.pickedOn);
  const select = useSelectedDayStore((s) => s.select);
  const reset = useSelectedDayStore((s) => s.reset);
  const day = resolveSelectedDay({ picked, pickedOn, today, minDay });
  return {
    day,
    today,
    isToday: day === today,
    minDay,
    select: (next) => select(next, today),
    goToday: reset,
  };
}
