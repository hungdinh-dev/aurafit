import { nutrition } from '@aurafit/core';
import type { TFunction } from 'i18next';

import type { Formatter } from '@/features/coach/lib/format';

/**
 * "Mỡ bão hòa 3,2 g · Cholesterol 186 mg · Caffeine ? · Cồn 0 g" for one logged item, or null when
 * nothing is known (old logs, quick add). An unknown value reads "?", never 0.
 */
export function extrasLine(
  t: TFunction<'nutrition'> | TFunction,
  f: Pick<Formatter, 'num'>,
  item: nutrition.ExtraLike,
): string | null {
  const x = nutrition.toExtras(item);
  if (!nutrition.hasAnyExtra(x)) return null;
  const tt = t as unknown as (key: string, options?: Record<string, unknown>) => string;
  const g = (v: number | null) =>
    v == null ? tt('nutrition:detail.unknown') : tt('nutrition:detail.extrasG', { v: f.num(v, 1) });
  const mg = (v: number | null) =>
    v == null ? tt('nutrition:detail.unknown') : tt('nutrition:detail.extrasMg', { v: f.num(v) });
  return tt('nutrition:detail.extrasLine', {
    sat: g(x.sat_fat_g),
    chol: mg(x.cholesterol_mg),
    caf: mg(x.caffeine_mg),
    alc: g(x.alcohol_g),
  });
}
