/**
 * WRK-33 – the suggested training week, from the weekdays the user chose in the survey (Q8).
 * The template follows the number of days (generator's `chooseTemplate`): 2–3 → Full Body A/B,
 * 4 → Upper / Lower, 5 → Push · Pull · Legs + Upper · Lower, 6 → Push · Pull · Legs twice; home and
 * bodyweight equipment keep their own templates. Sessions go on the chosen days in template order,
 * so 2-3-4-6-7 (Mon, Tue, Wed, Fri, Sat) gives Push, Pull, Legs, rest, Upper, Lower.
 *
 * Our own rules (not from a source): at most 6 training days (7 chosen → Sunday rests), at least 2
 * (1 chosen → a second day 3 days later) so each muscle can be trained 2×/week [12, Schoenfeld 2016].
 */
import { chooseTemplate } from './generator';
import { getTemplate, type SessionFocus, type TemplateSlug } from './templates';
import { defaultWeekdays } from './schedule';
import type { EquipmentCode, MuscleGroupCode } from './types';

export const MAX_TRAINING_DAYS = 6;
export const MIN_TRAINING_DAYS = 2;

export interface SuggestedDay {
  /** 1 = Monday … 7 = Sunday. */
  dayOfWeek: number;
  /** Template session trained that day, null on a rest day. */
  rotationIndex: number | null;
  focus: SessionFocus | null;
}

export interface WeekSuggestion {
  templateSlug: TemplateSlug;
  /** Training weekdays used, sorted. */
  weekdays: number[];
  /** Monday … Sunday. */
  days: SuggestedDay[];
  /** Chosen days turned into rest days (7 chosen). */
  dropped: number[];
  /** Days added to reach 2 (1 chosen). */
  added: number[];
  /** No days were chosen: the default spread for 3 days was used. */
  usedDefault: boolean;
}

/** Valid, unique, sorted weekdays. */
export function normalizeWeekdays(days: readonly number[] | null | undefined): number[] {
  return [...new Set(days ?? [])].filter((d) => Number.isInteger(d) && d >= 1 && d <= 7).sort((a, b) => a - b);
}

export function suggestWeek(input: {
  weekdays: readonly number[] | null | undefined;
  availableEquipment: readonly EquipmentCode[];
  priorityGroups?: readonly MuscleGroupCode[];
}): WeekSuggestion {
  let weekdays = normalizeWeekdays(input.weekdays);
  const usedDefault = weekdays.length === 0;
  if (usedDefault) weekdays = defaultWeekdays(3);
  const dropped: number[] = [];
  const added: number[] = [];
  while (weekdays.length > MAX_TRAINING_DAYS) dropped.push(weekdays.pop()!);
  if (weekdays.length < MIN_TRAINING_DAYS) {
    const first = weekdays[0]!;
    const extra = ((first + 2) % 7) + 1;
    added.push(extra);
    weekdays = normalizeWeekdays([first, extra]);
  }
  const templateSlug = chooseTemplate({
    daysPerWeek: weekdays.length,
    availableEquipment: input.availableEquipment,
    priorityGroups: input.priorityGroups,
  });
  const sessions = getTemplate(templateSlug).sessions;
  const days: SuggestedDay[] = [1, 2, 3, 4, 5, 6, 7].map((dayOfWeek) => {
    const i = weekdays.indexOf(dayOfWeek);
    const s = i >= 0 ? sessions[i % sessions.length]! : null;
    return { dayOfWeek, rotationIndex: s ? s.rotationIndex : null, focus: s ? s.focus : null };
  });
  return { templateSlug, weekdays, days, dropped: dropped.sort((a, b) => a - b), added, usedDefault };
}

/** Same training weekdays (order and duplicates ignored). */
export function sameWeekdays(a: readonly number[], b: readonly number[]): boolean {
  const x = normalizeWeekdays(a);
  const y = normalizeWeekdays(b);
  return x.length === y.length && x.every((d, i) => d === y[i]);
}
