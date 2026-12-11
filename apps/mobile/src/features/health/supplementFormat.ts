import { health } from '@aurafit/core';
import type { TFunction } from 'i18next';

/**
 * Text helpers for supplements (pure, no React Native, testable). `t` is bound to the `health`
 * namespace; weekday names come from `nutrition:weekdays`.
 */
type T = TFunction<['health', 'nutrition']> | TFunction<'health'> | TFunction<['health', 'common']>;
/** Keys built at run time (units, anchors, weekdays) – checked by the i18n tests, not by the compiler. */
type Loose = (key: string, options?: Record<string, unknown>) => string;

const fmt = (n: number) => (Number.isInteger(n) ? String(n) : String(Math.round(n * 10) / 10).replace('.', ','));

export function unitLabel(t: T, unit: string, amount: number): string {
  const key = (health.SUPPLEMENT_DOSE_UNITS as readonly string[]).includes(unit) ? unit : 'other';
  return (t as unknown as Loose)(`health:supp.unit.${key}`, { count: amount });
}

/** "2 viên nang" / "1 capsule". */
export function doseText(t: T, amount: number, unit: string): string {
  return (t as unknown as Loose)('health:supp.doseValue', { amount: fmt(amount), unit: unitLabel(t, unit, amount) });
}

/** "2 lần/ngày · Sau ăn sáng, Sau ăn tối · chỉ T2, T4". */
export function scheduleText(t: T, row: { doses: unknown; weekdays: number[] | null }): string {
  const tt = t as unknown as Loose;
  const doses = health.parseDoses(row.doses);
  const parts = [
    tt('health:supp.perDay', { count: doses.length }),
    doses.map((d) => tt(`health:supp.anchor.${d.anchor}`)).join(', '),
  ];
  const days = health.normalizeWeekdays(row.weekdays);
  if (days) parts.push(tt('health:supp.weekdaysOnly', { days: days.map((d) => tt(`nutrition:weekdays.${d}`)).join(', ') }));
  return parts.filter(Boolean).join(' · ');
}

/** "EPA 360 mg, DHA 240 mg mỗi ngày", or null without ingredients. */
export function ingredientsText(t: T, row: { ingredients: unknown; doses: unknown }): string | null {
  const list = health.dailyIngredients(row);
  if (list.length === 0) return null;
  return (t as unknown as Loose)('health:supp.ingredientsPerDay', {
    list: list.map((i) => `${i.name} ${fmt(i.amount)} ${i.unit}`).join(', '),
  });
}
