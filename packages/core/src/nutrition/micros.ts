/**
 * NUT-21 · Vi chất. The micronutrients the food library can return (`public.food_micros`), in the
 * order and groups food detail shows them, with the adult Daily Value where one exists.
 *
 * Daily Values: US FDA, Food Labeling: Revision of the Nutrition and Supplement Facts Labels
 * (2016), adults and children 4 years and older. Used only for "% of a day"; Vietnam's own
 * recommendations (Viện Dinh dưỡng, 2016) differ by age and sex, which the app does not ask yet.
 */
import type { ExtraNutrients } from './extras';
import type { Nutrients } from './types';

export type MicroGroup = 'minerals' | 'vitamins' | 'carotenoids' | 'fats' | 'aminoAcids';

export type MicroUnit = 'mg' | 'μg' | 'g';

export type MicroDef = {
  key: string;
  group: MicroGroup;
  unit: MicroUnit;
  /** Adult Daily Value in `unit`, null when there is none. */
  dv: number | null;
};

const def = (group: MicroGroup, unit: MicroUnit, list: [string, number | null][]): MicroDef[] =>
  list.map(([key, dv]) => ({ key, group, unit, dv }));

export const MICRO_DEFS: readonly MicroDef[] = [
  ...def('minerals', 'mg', [
    ['calcium_mg', 1300],
    ['iron_mg', 18],
    ['magnesium_mg', 420],
    ['phosphorus_mg', 1250],
    ['potassium_mg', 4700],
    ['zinc_mg', 11],
    ['copper_mg', 0.9],
    ['manganese_mg', 2.3],
  ]),
  ...def('minerals', 'μg', [['selenium_ug', 55]]),
  ...def('vitamins', 'μg', [
    ['vit_a_ug', 900],
    ['retinol_ug', null],
  ]),
  ...def('vitamins', 'mg', [
    ['vit_b1_mg', 1.2],
    ['vit_b2_mg', 1.3],
    ['vit_b3_mg', 16],
    ['vit_b5_mg', 5],
    ['vit_b6_mg', 1.7],
  ]),
  ...def('vitamins', 'μg', [
    ['folate_ug', 400],
    ['vit_b12_ug', 2.4],
  ]),
  ...def('vitamins', 'mg', [['vit_c_mg', 90]]),
  ...def('vitamins', 'μg', [['vit_d_ug', 20]]),
  ...def('vitamins', 'mg', [['vit_e_mg', 15]]),
  ...def('vitamins', 'μg', [['vit_k_ug', 120]]),
  ...def('vitamins', 'mg', [['choline_mg', 550]]),
  ...def('carotenoids', 'μg', [
    ['beta_carotene_ug', null],
    ['alpha_carotene_ug', null],
    ['beta_cryptoxanthin_ug', null],
    ['lycopene_ug', null],
    ['lutein_zeaxanthin_ug', null],
  ]),
  ...def('fats', 'g', [
    ['mufa_g', null],
    ['pufa_g', null],
    ['mufa_pufa_g', null],
    ['trans_g', null],
    ['la_g', null],
    ['ala_g', null],
    ['epa_g', null],
    ['dha_g', null],
  ]),
  ...def('aminoAcids', 'mg', [
    ['histidine_mg', null],
    ['isoleucine_mg', null],
    ['leucine_mg', null],
    ['lysine_mg', null],
    ['methionine_mg', null],
    ['cystine_mg', null],
    ['phenylalanine_mg', null],
    ['tyrosine_mg', null],
    ['threonine_mg', null],
    ['tryptophan_mg', null],
    ['valine_mg', null],
    ['arginine_mg', null],
    ['alanine_mg', null],
    ['aspartic_acid_mg', null],
    ['glutamic_acid_mg', null],
    ['glycine_mg', null],
    ['proline_mg', null],
    ['serine_mg', null],
  ]),
];

export const MICRO_GROUPS: readonly MicroGroup[] = ['minerals', 'vitamins', 'carotenoids', 'fats', 'aminoAcids'];

const BY_KEY = new Map(MICRO_DEFS.map((d) => [d.key, d]));

export type MicroRow = { key: string; amount: number };

export type MicroLine = MicroDef & {
  amount: number;
  /** Share of the Daily Value in percent, rounded; null without one. */
  dvPct: number | null;
};

/**
 * Micronutrients of a portion, grouped in display order. `rows` are per serving of the food
 * (as the library stores them); `servings` is how many of those servings the portion is. Unknown
 * keys and non-finite amounts are dropped; groups without rows are left out.
 */
export function microLines(rows: readonly MicroRow[], servings: number): { group: MicroGroup; lines: MicroLine[] }[] {
  const factor = Number.isFinite(servings) && servings > 0 ? servings : 0;
  const known = new Map<string, number>();
  for (const r of rows) {
    const a = Number(r.amount);
    if (BY_KEY.has(r.key) && Number.isFinite(a) && a >= 0) known.set(r.key, a * factor);
  }
  return MICRO_GROUPS.map((group) => ({
    group,
    lines: MICRO_DEFS.filter((d) => d.group === group && known.has(d.key)).map((d) => {
      const amount = known.get(d.key)!;
      return { ...d, amount, dvPct: d.dv ? Math.round((amount / d.dv) * 100) : null };
    }),
  })).filter((g) => g.lines.length > 0);
}

/** Decimals that keep small amounts readable: 0.06 mg, 3.2 mg, 258 mg. */
export function microDecimals(amount: number): number {
  return amount === 0 ? 0 : amount < 1 ? 2 : amount < 10 ? 1 : 0;
}

// ------------------------------------------------------------------ full nutrition facts

export type FactUnit = 'kcal' | 'g' | 'mg' | 'μg';

/** Where the name of a line lives: the nutrition label keys or the micronutrient keys. */
export type FactSource = 'label' | 'micro';

export type FactSection = 'macros' | 'minerals' | 'vitamins' | 'other' | 'carotenoids' | 'fats' | 'aminoAcids';

export type FactLine = {
  key: string;
  source: FactSource;
  unit: FactUnit;
  /** Amount in the portion; null when the source has no number (shown as "—"). */
  amount: number | null;
  /** Share of the adult Daily Value in percent, rounded; null without a value or a DV. */
  dvPct: number | null;
  level: 0 | 1;
  bold: boolean;
};

export type FactGroup = { section: FactSection; lines: FactLine[] };

export type FactsInput = {
  /** Nutrients of the portion (already scaled). */
  nutrients: Nutrients;
  /** Keys of `nutrients` the source has no number for. */
  missing?: readonly string[];
  /** Saturated fat, cholesterol, caffeine and alcohol of the portion. */
  extras?: ExtraNutrients | null;
  water_g?: number | null;
  /** Library micronutrients per serving of the food, and how many servings the portion is. */
  micros?: readonly MicroRow[];
  servings?: number;
};

/** The minerals and vitamins every food shows, in this order, with "—" when there is no number. */
export const CORE_MINERALS = [
  'potassium_mg',
  'calcium_mg',
  'phosphorus_mg',
  'magnesium_mg',
  'iron_mg',
  'zinc_mg',
  'copper_mg',
  'manganese_mg',
  'selenium_ug',
] as const;

export const CORE_VITAMINS = [
  'vit_a_ug',
  'vit_b1_mg',
  'vit_b2_mg',
  'vit_b3_mg',
  'vit_b5_mg',
  'vit_b6_mg',
  'folate_ug',
  'vit_b12_ug',
  'vit_c_mg',
  'vit_d_ug',
  'vit_e_mg',
  'vit_k_ug',
] as const;

/** Fat parts shown under total fat, always. */
const FAT_PARTS = ['trans_g', 'mufa_g', 'pufa_g'] as const;

/** FDA 2016 adult Daily Values of the label lines (sugar, water and energy have none). */
const LABEL_DV: Readonly<Record<string, number>> = {
  carb_g: 275,
  fiber_g: 28,
  protein_g: 50,
  fat_g: 78,
  sat_fat_g: 20,
  cholesterol_mg: 300,
  sodium_mg: 2300,
};

const pct = (amount: number | null, dv: number | null | undefined) => (amount == null || !dv ? null : Math.round((amount / dv) * 100));
const finite = (v: number | null | undefined) => (v != null && Number.isFinite(v) && v >= 0 ? v : null);

/**
 * The full "Thông tin dinh dưỡng" list of a portion, the same for every food: energy, carbohydrate
 * (sugar, fibre), protein, fat (saturated, trans, mono-, polyunsaturated), cholesterol and water;
 * the core minerals (sodium first) and vitamins, with `amount: null` where the source has no
 * number; then the other micronutrients the source has (choline, carotenoids, fatty acids, amino
 * acids), only when present.
 */
export function nutritionFacts(input: FactsInput): FactGroup[] {
  const n = input.nutrients;
  const missing = new Set(input.missing ?? []);
  const extras = input.extras ?? null;
  const factor = Number.isFinite(input.servings) && (input.servings ?? 0) > 0 ? input.servings! : 0;
  const micro = new Map<string, number>();
  for (const r of input.micros ?? []) {
    const a = Number(r.amount);
    if (BY_KEY.has(r.key) && Number.isFinite(a) && a >= 0) micro.set(r.key, a * factor);
  }

  const label = (key: keyof Nutrients, unit: FactUnit, level: 0 | 1 = 0, bold = false): FactLine => {
    const amount = missing.has(key) ? null : finite(n[key]);
    return { key, source: 'label', unit, amount, dvPct: pct(amount, LABEL_DV[key]), level, bold };
  };
  const extra = (key: string, amount: number | null, unit: FactUnit, level: 0 | 1 = 0): FactLine => ({
    key,
    source: 'label',
    unit,
    amount: finite(amount),
    dvPct: pct(finite(amount), LABEL_DV[key]),
    level,
    bold: false,
  });
  const microLine = (key: string, level: 0 | 1 = 0): FactLine => {
    const d = BY_KEY.get(key)!;
    const amount = micro.has(key) ? micro.get(key)! : null;
    return { key, source: 'micro', unit: d.unit, amount, dvPct: pct(amount, d.dv), level, bold: false };
  };

  const macros: FactLine[] = [
    label('kcal', 'kcal', 0, true),
    label('carb_g', 'g', 0, true),
    label('sugar_g', 'g', 1),
    label('fiber_g', 'g', 1),
    label('protein_g', 'g', 0, true),
    label('fat_g', 'g', 0, true),
    extra('sat_fat_g', extras?.sat_fat_g ?? null, 'g', 1),
    ...FAT_PARTS.map((k) => microLine(k, 1)),
    extra('cholesterol_mg', extras?.cholesterol_mg ?? null, 'mg'),
    extra('water_g', input.water_g ?? null, 'g'),
  ];
  if (extras?.caffeine_mg) macros.push(extra('caffeine_mg', extras.caffeine_mg, 'mg'));
  if (extras?.alcohol_g) macros.push(extra('alcohol_g', extras.alcohol_g, 'g'));

  const shown = new Set<string>([...FAT_PARTS, ...CORE_MINERALS, ...CORE_VITAMINS]);
  const present = (group: MicroGroup) => MICRO_DEFS.filter((d) => d.group === group && !shown.has(d.key) && micro.has(d.key)).map((d) => microLine(d.key));

  const groups: FactGroup[] = [
    { section: 'macros', lines: macros },
    { section: 'minerals', lines: [label('sodium_mg', 'mg'), ...CORE_MINERALS.map((k) => microLine(k))] },
    { section: 'vitamins', lines: CORE_VITAMINS.map((k) => microLine(k)) },
    { section: 'other', lines: [...present('minerals'), ...present('vitamins')] },
    { section: 'carotenoids', lines: present('carotenoids') },
    { section: 'fats', lines: present('fats') },
    { section: 'aminoAcids', lines: present('aminoAcids') },
  ];
  return groups.filter((g) => g.lines.length > 0);
}

/** How many lines of the facts have a number, of how many shown. */
export function factsCount(groups: readonly FactGroup[]): { known: number; total: number } {
  const lines = groups.flatMap((g) => g.lines);
  return { known: lines.filter((l) => l.amount != null).length, total: lines.length };
}

/** Decimals of a fact value: 0 for energy, 1–2 for grams, `microDecimals` for mg and μg. */
export function factDecimals(unit: FactUnit, amount: number): number {
  if (unit === 'kcal') return 0;
  if (unit === 'g') return amount === 0 ? 0 : amount < 1 ? 2 : 1;
  return microDecimals(amount);
}
