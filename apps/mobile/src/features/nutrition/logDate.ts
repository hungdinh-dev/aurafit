import { time } from '@aurafit/core';

import { MEAL_SLOTS, asMealSlot, slotForTime, type MealSlot } from './analysis';

type LocalDate = time.LocalDate;

/**
 * The day an add-food flow logs for (PRG-05 FR-6 "Ghi bù bữa ăn"). Today opens `/food/add` with
 * `date=YYYY-MM-DD` for a past day; every screen of the flow carries it next to `slot` and passes
 * it to the save. `null` = today, which keeps today's behaviour exactly (local date and time of the
 * save, the slot by the clock). Pure – no React, no I/O.
 */

/**
 * Usual clock time of each slot (minutes after midnight), each inside its `slotForTime` window –
 * the `eaten_at` of a meal logged for a past day, where "now" would be on another day.
 */
export const SLOT_USUAL_MIN: Readonly<Record<MealSlot, number>> = {
  breakfast: 7 * 60,
  lunch: 12 * 60,
  dinner: 19 * 60,
  snack: 15 * 60 + 30,
};

/**
 * The route's `date` when it is a real past day the account can log for: a valid `YYYY-MM-DD`,
 * before `today` and not before `minDay` (account start, `null` while unknown). Anything else –
 * missing, malformed, today, the future, before the account – is `null` (= log for today).
 */
export function resolveLogDate(raw: unknown, today: LocalDate, minDay: LocalDate | null = null): LocalDate | null {
  const value: unknown = Array.isArray(raw) ? raw[0] : raw;
  if (typeof value !== 'string' || !time.isValidLocalDate(value)) return null;
  if (time.compareDates(value, today) >= 0) return null;
  if (minDay && time.isValidLocalDate(minDay) && time.compareDates(value, minDay) < 0) return null;
  return value;
}

/**
 * Slot a screen starts on: the route's `slot` when given; today the slot of the clock; a past day
 * the first slot (the current time says nothing about a day already gone).
 */
export function defaultLogSlot(paramSlot: string | null | undefined, logDate: LocalDate | null, nowMin: number): MealSlot {
  if (paramSlot) return asMealSlot(paramSlot);
  return logDate ? (MEAL_SLOTS[0] ?? 'breakfast') : slotForTime(nowMin);
}

/** `eaten_at` (UTC ISO) of a meal logged for a past `day`: that day at the slot's usual time in `timeZone`. */
export function pastEatenAt(day: LocalDate, slot: MealSlot, timeZone: string): string {
  return time.zonedTimeToUtc(day, SLOT_USUAL_MIN[slot], timeZone).toISOString();
}

/**
 * `local_date` + `eaten_at` of a new meal. No date (or one that is not a past day when the save
 * runs) → today, eaten `now` – exactly as before. A past day → that day at the slot's usual time.
 */
export function mealTimeFields(
  date: LocalDate | null | undefined,
  slot: MealSlot,
  now: Date,
  timeZone: string,
): { local_date: LocalDate; eaten_at: string } {
  const today = time.localDate(now, timeZone);
  const day = resolveLogDate(date, today);
  if (!day) return { local_date: today, eaten_at: now.toISOString() };
  return { local_date: day, eaten_at: pastEatenAt(day, slot, timeZone) };
}

/** Route params with the log date next to them – only when there is one (a past day). */
export function withLogDate<P extends Record<string, string>>(params: P, logDate: LocalDate | null): P & { date?: LocalDate } {
  return logDate ? { ...params, date: logDate } : params;
}
