import { nutrition } from '@aurafit/core';

import { z } from '@/lib/zod';

import { defaultServing } from './foodSources';
import type { PortionLabels, TrayFood, VddRegion } from './tray';

const amount = z.number().nonnegative();
export const catalogSchema = z.array(z.object({
  id: z.string().startsWith('vdd:'),
  kind: z.enum(['dish', 'ingredient']),
  name: z.string().min(1),
  name_en: z.string().nullish(),
  kcal: amount, protein_g: amount.nullable(), carb_g: amount.nullable(), fat_g: amount.nullable(),
  fiber_g: amount.nullable(), sugar_g: amount.nullable(), sodium_mg: amount.nullable(),
  // food_catalog_v3 (16/12): from the same VDD source rows; absent in older caches.
  sat_fat_g: amount.nullish(), cholesterol_mg: amount.nullish(), water_g: amount.nullish(),
})).refine(rows => new Set(rows.map(r => r.id)).size === rows.length);
export type CatalogRow = z.infer<typeof catalogSchema>[number];

const REGIONS: readonly VddRegion[] = ['VPF', 'SFF', 'HAN', 'HAP'];

/** Region of a VDD dish from its code ("vdd:dish:HAP-211054" → HAP); null for foods per 100 g. */
export function regionOf(id: string): VddRegion | null {
  const code = /^vdd:dish:([A-Z]+)-/.exec(id)?.[1];
  return REGIONS.find(r => r === code) ?? null;
}

/** Name without the " · Hải Phòng" / " · 13022" suffix that tells duplicates apart, folded. */
const nameKey = (name: string) => nutrition.foldText(name.split(' · ')[0] ?? name);

/** Same-name references with a known weight: VDD foods per 100 g and built-in AuraFit dishes. */
export interface CatalogIndex {
  per100: ReadonlyMap<string, readonly CatalogRow[]>;
  builtin: ReadonlyMap<string, readonly nutrition.BuiltinFood[]>;
}

const indexes = new WeakMap<readonly CatalogRow[], CatalogIndex>();

function push<T>(map: Map<string, T[]>, key: string, value: T) {
  const list = map.get(key);
  if (!list) map.set(key, [value]);
  else if (!list.includes(value)) list.push(value);
}

export function catalogIndex(rows: readonly CatalogRow[]): CatalogIndex {
  const cached = indexes.get(rows);
  if (cached) return cached;
  const per100 = new Map<string, CatalogRow[]>();
  for (const row of rows) if (row.kind === 'ingredient') push(per100, nameKey(row.name), row);
  const builtin = new Map<string, nutrition.BuiltinFood[]>();
  for (const food of nutrition.FOOD_DB) {
    for (const name of [food.name, ...food.aliases]) push(builtin, nutrition.foldText(name), food);
  }
  const index = { per100, builtin };
  indexes.set(rows, index);
  return index;
}

/**
 * Weight of one VDD dish serving (the source gives none), from a same-name reference with the
 * same protein / carb / fat split (`nutrition.estimateServingGrams`). Null when nothing matches.
 */
export function dishGrams(row: CatalogRow, index: CatalogIndex): number | null {
  return dishWeight(row, index)?.grams ?? null;
}

/** `dishGrams` plus whether the reference is a drink (the weight is then ml). */
function dishWeight(row: CatalogRow, index: CatalogIndex): { grams: number; liquid: boolean } | null {
  const key = nameKey(row.name);
  const refs: (nutrition.WeightedProfile & { liquid: boolean })[] = [
    ...(index.per100.get(key) ?? []).map(r => ({ ...r, grams: 100, liquid: false })),
    ...(index.builtin.get(key) ?? []).map(f => ({ kcal: f.kcal, protein_g: f.protein_g, carb_g: f.carb_g, fat_g: f.fat_g, grams: f.serving.grams, liquid: !!f.serving.liquid })),
  ];
  const best = nutrition.estimateServingGrams(row, refs);
  return best ? { grams: best.grams, liquid: best.ref.liquid } : null;
}

export function catalogFood(row: CatalogRow, labels: PortionLabels, index?: CatalogIndex): TrayFood {
  const missing = (['protein_g', 'carb_g', 'fat_g', 'fiber_g', 'sugar_g', 'sodium_mg'] as const).filter(k => row[k] === null);
  const dish = row.kind === 'dish';
  const weight = dish && index ? dishWeight(row, index) : null;
  const grams = weight?.grams ?? null;
  const sibling = dish && index ? index.per100.get(nameKey(row.name))?.[0] ?? null : null;
  return {
    key: row.id, source: 'builtin', builtinId: row.id,
    name: (labels.lang === 'en' && row.name_en || row.name).slice(0,120),
    serving: dish ? { ...defaultServing(labels), grams, ...(weight?.liquid ? { liquid: true } : {}) } : { qty: 100, unit: 'g', unitEn: 'g', grams: 100 },
    // Legacy totals require numbers. Add only the known contribution and persist the missing keys.
    missing,
    per: {
      kcal: row.kcal, protein_g: row.protein_g ?? 0, carb_g: row.carb_g ?? 0, fat_g: row.fat_g ?? 0,
      fiber_g: row.fiber_g ?? 0, sugar_g: row.sugar_g ?? 0, sodium_mg: row.sodium_mg ?? 0,
    },
    perExtras: { sat_fat_g: row.sat_fat_g ?? null, cholesterol_mg: row.cholesterol_mg ?? null, caffeine_mg: null, alcohol_g: null },
    water_g: row.water_g ?? null,
    vdd: dish ? { region: regionOf(row.id), estimated: grams != null, per100: sibling ? catalogFood(sibling, labels) : null } : null,
  };
}

export function findCatalog(rows: readonly CatalogRow[], query: string, labels: PortionLabels, keep: (food: TrayFood) => boolean = () => true) {
  const index = catalogIndex(rows);
  const search = (kind: CatalogRow['kind']) => nutrition.searchFoods(
    query, rows.filter(row => row.kind === kind),
    row => ({ names: labels.lang === 'en' ? [row.name_en || row.name, row.name] : [row.name, row.name_en || row.name] }),
    { limit: rows.length },
  ).map(row => catalogFood(row, labels, index)).filter(keep).slice(0, 24);
  return { dishes: search('dish'), ingredients: search('ingredient') };
}
