/**
 * Extra nutrients tracked next to the seven core ones (health tracking v2): saturated fat,
 * dietary cholesterol, caffeine and pure alcohol. Stored as NULLABLE columns of the same name
 * in `meal_items`, `saved_foods`, `saved_food_items` (`*_100g` in `barcode_products`).
 *
 * `null` means UNKNOWN, never 0: meals logged before v2, quick add and foods without data stay
 * unknown, and day totals report how many items were counted instead of pretending they had none.
 *
 * Reference values (shown on the admin "Formulas & sources" page):
 * - Saturated fat < 10 % of energy – WHO, "Healthy diet" fact sheet / saturated fatty acid
 *   guideline (2023). Limit in grams = kcal × 0.10 / 9 kcal per gram of fat.
 * - Dietary cholesterol: no default limit. The Dietary Guidelines for Americans 2015–2020
 *   dropped the 300 mg/day cap; users can set a personal limit (e.g. from their doctor).
 * - Caffeine ≤ 400 mg/day for healthy adults – EFSA Scientific Opinion on the safety of
 *   caffeine (2015).
 * - Standard drink = 10 g pure alcohol – WHO (AUDIT manual, 2001).
 */

export interface ExtraNutrients {
  sat_fat_g: number | null;
  cholesterol_mg: number | null;
  caffeine_mg: number | null;
  alcohol_g: number | null;
}

export type ExtraKey = keyof ExtraNutrients;

export const EXTRA_KEYS: readonly ExtraKey[] = ['sat_fat_g', 'cholesterol_mg', 'caffeine_mg', 'alcohol_g'] as const;

/** Decimals kept when storing (matches the column types: numeric(6,1) / integer). */
export const EXTRA_DECIMALS: Readonly<Record<ExtraKey, number>> = {
  sat_fat_g: 1,
  cholesterol_mg: 0,
  caffeine_mg: 0,
  alcohol_g: 1,
};

/** WHO: saturated fat below 10 % of total energy. */
export const SAT_FAT_ENERGY_SHARE = 0.1;
/** kcal per gram of fat (Atwater). */
export const KCAL_PER_G_FAT = 9;
/** EFSA 2015: up to 400 mg caffeine a day is of no safety concern for healthy adults. */
export const CAFFEINE_DAILY_LIMIT_MG = 400;
/** WHO standard drink: 10 g of pure alcohol. */
export const STANDARD_DRINK_G = 10;
/** Allowed personal cholesterol limit (`profiles.cholesterol_limit_mg`). */
export const CHOLESTEROL_LIMIT_RANGE = { min: 50, max: 1000 } as const;

export type ExtraLike = Partial<Record<ExtraKey, number | null | undefined>>;

const clean = (v: number | null | undefined): number | null => (v == null || !Number.isFinite(v) ? null : Math.max(0, v));

export function unknownExtras(): ExtraNutrients {
  return { sat_fat_g: null, cholesterol_mg: null, caffeine_mg: null, alcohol_g: null };
}

/** Reads the four columns from any row; missing / non-finite → `null` (unknown). */
export function toExtras(row: ExtraLike | null | undefined): ExtraNutrients {
  return {
    sat_fat_g: clean(row?.sat_fat_g),
    cholesterol_mg: clean(row?.cholesterol_mg),
    caffeine_mg: clean(row?.caffeine_mg),
    alcohol_g: clean(row?.alcohol_g),
  };
}

function roundTo(v: number, decimals: number): number {
  const f = 10 ** decimals;
  return Math.round(v * f) / f;
}

/** Rounded for storage; unknown stays unknown. */
export function roundExtras(e: ExtraLike): ExtraNutrients {
  const x = toExtras(e);
  const out = unknownExtras();
  for (const k of EXTRA_KEYS) {
    const v = x[k];
    out[k] = v == null ? null : roundTo(v, EXTRA_DECIMALS[k]);
  }
  return out;
}

/** × factor (portion); unknown stays unknown. Not rounded. */
export function scaleExtras(e: ExtraLike, factor: number): ExtraNutrients {
  const x = toExtras(e);
  const f = Number.isFinite(factor) ? Math.max(0, factor) : 0;
  const out = unknownExtras();
  for (const k of EXTRA_KEYS) {
    const v = x[k];
    out[k] = v == null ? null : v * f;
  }
  return out;
}

/** True when at least one of the four is known. */
export function hasAnyExtra(e: ExtraLike | null | undefined): boolean {
  const x = toExtras(e);
  return EXTRA_KEYS.some((k) => x[k] != null);
}

/**
 * Sum of a list where every part must be known: one unknown part makes the key unknown
 * (a combo / saved food with an unknown ingredient has an unknown total).
 */
export function sumExtrasStrict(items: readonly ExtraLike[]): ExtraNutrients {
  const out = unknownExtras();
  if (items.length === 0) return out;
  for (const k of EXTRA_KEYS) {
    let total = 0;
    let known = true;
    for (const it of items) {
      const v = clean(it[k]);
      if (v == null) {
        known = false;
        break;
      }
      total += v;
    }
    out[k] = known ? total : null;
  }
  return out;
}

/** Day / meal totals: known values added up, plus how many items had a value for each key. */
export interface ExtraTotals {
  totals: Record<ExtraKey, number>;
  known: Record<ExtraKey, number>;
  count: number;
}

export function sumExtras(items: readonly ExtraLike[]): ExtraTotals {
  const totals = { sat_fat_g: 0, cholesterol_mg: 0, caffeine_mg: 0, alcohol_g: 0 };
  const known = { sat_fat_g: 0, cholesterol_mg: 0, caffeine_mg: 0, alcohol_g: 0 };
  for (const it of items) {
    for (const k of EXTRA_KEYS) {
      const v = clean(it[k]);
      if (v == null) continue;
      totals[k] += v;
      known[k] += 1;
    }
  }
  return { totals, known, count: items.length };
}

/** WHO limit in grams for a day's energy (kcal × 10 % / 9), one decimal; 0 when kcal is unknown. */
export function satFatLimitG(kcal: number | null | undefined): number {
  if (kcal == null || !Number.isFinite(kcal) || kcal <= 0) return 0;
  return roundTo((kcal * SAT_FAT_ENERGY_SHARE) / KCAL_PER_G_FAT, 1);
}

/** Share of energy from saturated fat (0–1), or null when kcal is 0. */
export function satFatEnergyShare(satFatG: number, kcal: number): number | null {
  if (!Number.isFinite(kcal) || kcal <= 0) return null;
  return (Math.max(0, satFatG) * KCAL_PER_G_FAT) / kcal;
}

/** Standard drinks (10 g each), one decimal. */
export function standardDrinks(alcoholG: number | null | undefined): number {
  if (alcoholG == null || !Number.isFinite(alcoholG) || alcoholG <= 0) return 0;
  return roundTo(alcoholG / STANDARD_DRINK_G, 1);
}

/** Grams of alcohol in a drink: volume (ml) × ABV (%) × 0.789 g/ml (ethanol density). */
export function alcoholGrams(volumeMl: number, abvPercent: number): number {
  if (!(volumeMl > 0) || !(abvPercent > 0)) return 0;
  return roundTo(volumeMl * (abvPercent / 100) * 0.789, 1);
}

export type ExtraLevel = 'none' | 'ok' | 'near' | 'over';

/** Against a limit: `near` from 80 %, `over` above it. `none` when there is no limit. */
export function levelAgainst(value: number, limit: number | null | undefined): ExtraLevel {
  if (limit == null || !(limit > 0)) return 'none';
  if (value > limit) return 'over';
  if (value >= limit * 0.8) return 'near';
  return 'ok';
}

export interface ExtraDaySummary {
  satFat: { g: number; limitG: number; level: ExtraLevel; known: number };
  cholesterol: { mg: number; limitMg: number | null; level: ExtraLevel; known: number };
  caffeine: { mg: number; limitMg: number; level: ExtraLevel; known: number };
  alcohol: { g: number; drinks: number; known: number };
  /** Items in the day. */
  count: number;
}

/**
 * One day's extras against the reference values. `kcalBasis` = the day's kcal target (or what
 * was eaten when there is no target). `cholesterolLimitMg` = the personal limit (none by default).
 */
export function extraDaySummary(
  items: readonly ExtraLike[],
  opts: { kcalBasis: number | null | undefined; cholesterolLimitMg?: number | null },
): ExtraDaySummary {
  const { totals, known, count } = sumExtras(items);
  const limitG = satFatLimitG(opts.kcalBasis);
  const cholLimit = opts.cholesterolLimitMg != null && opts.cholesterolLimitMg > 0 ? opts.cholesterolLimitMg : null;
  return {
    satFat: { g: roundTo(totals.sat_fat_g, 1), limitG, level: levelAgainst(totals.sat_fat_g, limitG), known: known.sat_fat_g },
    cholesterol: {
      mg: Math.round(totals.cholesterol_mg),
      limitMg: cholLimit,
      level: levelAgainst(totals.cholesterol_mg, cholLimit),
      known: known.cholesterol_mg,
    },
    caffeine: {
      mg: Math.round(totals.caffeine_mg),
      limitMg: CAFFEINE_DAILY_LIMIT_MG,
      level: levelAgainst(totals.caffeine_mg, CAFFEINE_DAILY_LIMIT_MG),
      known: known.caffeine_mg,
    },
    alcohol: { g: roundTo(totals.alcohol_g, 1), drinks: standardDrinks(totals.alcohol_g), known: known.alcohol_g },
    count,
  };
}

/** The items that contributed most to `key` (known, > 0), largest first. */
export function topContributors<T extends ExtraLike & { name: string }>(items: readonly T[], key: ExtraKey, limit = 3): T[] {
  return items
    .filter((i) => (clean(i[key]) ?? 0) > 0)
    .sort((a, b) => (clean(b[key]) ?? 0) - (clean(a[key]) ?? 0))
    .slice(0, limit);
}
