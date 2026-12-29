/**
 * State of the morning check-in form. The rule behind it: a number the user did not change or tick is
 * never saved, or the weight would look flat and the calories would be wrong. Pure – tested in
 * `__tests__/form.test.ts`.
 */
import { time } from '@aurafit/core';

import { WEIGHT_LIMITS, isNight, round1, type SleepTimes } from './defaults';

export const CHECKIN_PARTS = ['weight', 'sleep', 'feeling'] as const;
export type CheckinPart = (typeof CHECKIN_PARTS)[number];

/** From very tired to very well. */
export const FEELINGS = [1, 2, 3, 4, 5] as const;
export type Feeling = (typeof FEELINGS)[number];

/** A stored feeling as one of the five faces. */
export const asFeeling = (value: number | null): Feeling | null => FEELINGS.find((f) => f === value) ?? null;

/** `saved`: what the server has for today. `on`: the tick, always set once something is saved. */
interface Part<T> {
  value: T;
  on: boolean;
  saved: T | null;
}

export interface CheckinForm {
  weight: Part<number>;
  sleep: Part<SleepTimes>;
  /** 1–5, null = not answered. */
  feeling: { value: number | null; saved: number | null };
}

/** Only what the user confirmed. */
export interface CheckinEntry {
  weightKg?: number;
  sleep?: SleepTimes;
  feeling?: number;
}

export interface SavedToday {
  weightKg: number | null;
  sleep: SleepTimes | null;
  feeling: number | null;
}

export type FormAction =
  | { type: 'weightBy'; kg: number }
  | { type: 'sleepBy'; end: 'bed' | 'wake'; min: number }
  | { type: 'tick'; part: 'weight' | 'sleep' }
  | { type: 'feel'; value: number }
  /** The server has these parts now. */
  | { type: 'saved'; entry: CheckinEntry; parts: readonly CheckinPart[] };

const sameTimes = (a: SleepTimes, b: SleepTimes | null) => b !== null && a.bedMin === b.bedMin && a.wakeMin === b.wakeMin;

export function initForm(suggested: { weightKg: number; sleep: SleepTimes }, saved: SavedToday): CheckinForm {
  return {
    weight: { value: saved.weightKg ?? suggested.weightKg, on: saved.weightKg !== null, saved: saved.weightKg },
    sleep: { value: saved.sleep ?? suggested.sleep, on: saved.sleep !== null, saved: saved.sleep },
    feeling: { value: saved.feeling, saved: saved.feeling },
  };
}

const clock = (min: number) => ((min % time.MINUTES_PER_DAY) + time.MINUTES_PER_DAY) % time.MINUTES_PER_DAY;

/** The night with one end moved, null when that is no night any more. */
export function moveSleep({ bedMin, wakeMin }: SleepTimes, end: 'bed' | 'wake', min: number): SleepTimes | null {
  const next = end === 'bed' ? { bedMin: clock(bedMin + min), wakeMin } : { bedMin, wakeMin: clock(wakeMin + min) };
  return isNight(next) ? next : null;
}

/** The tick: confirms the number shown. On a saved part it only takes a change back. */
function flip<T>(part: Part<T>): Part<T> {
  return part.saved === null ? { ...part, on: !part.on } : { ...part, value: part.saved };
}

export function formReducer(form: CheckinForm, action: FormAction): CheckinForm {
  switch (action.type) {
    case 'weightBy': {
      const value = Math.min(WEIGHT_LIMITS.max, Math.max(WEIGHT_LIMITS.min, round1(form.weight.value + action.kg)));
      return { ...form, weight: { ...form.weight, value, on: true } };
    }
    case 'sleepBy': {
      const { value, saved } = form.sleep;
      const next = moveSleep(value, action.end, action.min);
      return next ? { ...form, sleep: { saved, value: saved && sameTimes(next, saved) ? saved : next, on: true } } : form;
    }
    case 'tick':
      return action.part === 'weight' ? { ...form, weight: flip(form.weight) } : { ...form, sleep: flip(form.sleep) };
    case 'feel': {
      const { value, saved } = form.feeling;
      return { ...form, feeling: { saved, value: action.value === value ? saved : action.value } };
    }
    case 'saved': {
      const { entry, parts } = action;
      const next = { ...form };
      if (parts.includes('weight') && entry.weightKg !== undefined) next.weight = { ...form.weight, on: true, saved: entry.weightKg };
      if (parts.includes('sleep') && entry.sleep) next.sleep = { ...form.sleep, on: true, saved: entry.sleep };
      if (parts.includes('feeling') && entry.feeling !== undefined) next.feeling = { ...form.feeling, saved: entry.feeling };
      return next;
    }
  }
}

/** `suggested` = shown only, `marked` = will be saved, `saved` = the server has this very value. */
export type PartStatus = 'suggested' | 'marked' | 'saved';

export function statusOf(form: CheckinForm): Record<CheckinPart, PartStatus> {
  const { weight, sleep, feeling } = form;
  const status = (saved: boolean, marked: boolean): PartStatus => (saved ? 'saved' : marked ? 'marked' : 'suggested');
  return {
    weight: status(weight.saved === weight.value, weight.on),
    sleep: status(sameTimes(sleep.value, sleep.saved), sleep.on),
    feeling: status(feeling.value !== null && feeling.value === feeling.saved, feeling.value !== null),
  };
}

export function partsWith(form: CheckinForm, wanted: PartStatus): CheckinPart[] {
  const status = statusOf(form);
  return CHECKIN_PARTS.filter((part) => status[part] === wanted);
}

/** What "Lưu" sends. */
export function entryOf(form: CheckinForm): CheckinEntry {
  const marked = partsWith(form, 'marked');
  return {
    ...(marked.includes('weight') ? { weightKg: form.weight.value } : null),
    ...(marked.includes('sleep') ? { sleep: form.sleep.value } : null),
    ...(marked.includes('feeling') && form.feeling.value !== null ? { feeling: form.feeling.value } : null),
  };
}

/** What the server has for today after this visit: the reply is about these numbers. */
export function savedOf(form: CheckinForm): SavedToday {
  return { weightKg: form.weight.saved, sleep: form.sleep.saved, feeling: form.feeling.saved };
}
