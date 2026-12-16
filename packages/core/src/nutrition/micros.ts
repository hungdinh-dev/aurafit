/**
 * NUT-21 · Vi chất. The micronutrients the food library can return (`public.food_micros`), in the
 * order and groups food detail shows them, with the adult Daily Value where one exists.
 *
 * Daily Values: US FDA, Food Labeling: Revision of the Nutrition and Supplement Facts Labels
 * (2016), adults and children 4 years and older. Used only for "% of a day"; Vietnam's own
 * recommendations (Viện Dinh dưỡng, 2016) differ by age and sex, which the app does not ask yet.
 */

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
