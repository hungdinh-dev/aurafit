import { nutrition } from '@aurafit/core';

import { z } from '@/lib/zod';

import { defaultServing } from './foodSources';
import type { PortionLabels, TrayFood } from './tray';

const amount = z.number().nonnegative();
export const catalogSchema = z.array(z.object({
  id: z.string().startsWith('vdd:'),
  kind: z.enum(['dish', 'ingredient']),
  name: z.string().min(1),
  name_en: z.string().nullish(),
  kcal: amount, protein_g: amount.nullable(), carb_g: amount.nullable(), fat_g: amount.nullable(),
  fiber_g: amount.nullable(), sugar_g: amount.nullable(), sodium_mg: amount.nullable(),
})).refine(rows => new Set(rows.map(r => r.id)).size === rows.length);
export type CatalogRow = z.infer<typeof catalogSchema>[number];

export function catalogFood(row: CatalogRow, labels: PortionLabels): TrayFood {
  const missing = (['protein_g', 'carb_g', 'fat_g', 'fiber_g', 'sugar_g', 'sodium_mg'] as const).filter(k => row[k] === null);
  return {
    key: row.id, source: 'builtin', builtinId: row.id,
    name: (labels.lang === 'en' && row.name_en || row.name).slice(0,120),
    serving: row.kind === 'ingredient' ? { qty: 100, unit: 'g', unitEn: 'g', grams: 100 } : defaultServing(labels),
    // Legacy totals require numbers. Add only the known contribution and persist the missing keys.
    missing,
    per: {
      kcal: row.kcal, protein_g: row.protein_g ?? 0, carb_g: row.carb_g ?? 0, fat_g: row.fat_g ?? 0,
      fiber_g: row.fiber_g ?? 0, sugar_g: row.sugar_g ?? 0, sodium_mg: row.sodium_mg ?? 0,
    },
  };
}

export function findCatalog(rows: readonly CatalogRow[], query: string, labels: PortionLabels, keep: (food: TrayFood) => boolean = () => true) {
  const search = (kind: CatalogRow['kind']) => nutrition.searchFoods(
    query, rows.filter(row => row.kind === kind),
    row => ({ names: labels.lang === 'en' ? [row.name_en || row.name, row.name] : [row.name, row.name_en || row.name] }),
    { limit: rows.length },
  ).map(row => catalogFood(row, labels)).filter(keep).slice(0, 24);
  return { dishes: search('dish'), ingredients: search('ingredient') };
}
