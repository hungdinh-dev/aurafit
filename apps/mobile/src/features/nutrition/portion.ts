/**
 * Vietnamese portion units (NUT-13): tô · bát · đĩa · cốc · miếng · gam, converted through grams.
 *
 * An item's nutrients refer to a REFERENCE portion (factor 1): the AI's "1 tô vừa (~550 g)", a
 * saved food's default portion, … `PortionRef` describes it (unit, how many units, grams). The
 * editor keeps a `factor` relative to that reference and shows it in any unit; switching units
 * keeps the amount of food (grams) the same. Without known grams only the reference unit is offered.
 */

export const PORTION_UNITS = ['serving', 'largeBowl', 'bowl', 'plate', 'cup', 'piece', 'gram'] as const;
export type PortionUnit = (typeof PORTION_UNITS)[number];

/** Typical weights of one unit when the dish does not say otherwise (design mockup 62). */
export const DEFAULT_UNIT_GRAMS: Record<Exclude<PortionUnit, 'serving'>, number> = {
  largeBowl: 450,
  bowl: 180,
  plate: 350,
  cup: 250,
  piece: 120,
  gram: 1,
};

/** Quick-pick multiples of one unit (NUT-13: ½ · 1 · 1½ · 2). */
export const QUICK_AMOUNTS = [0.5, 1, 1.5, 2] as const;

export const MIN_UNITS = 0.5;
export const MAX_UNITS = 20;
export const GRAM_STEP = 10;
export const MIN_GRAMS = 10;
export const MAX_GRAMS = 3000;
/** `meal_items.quantity` is numeric(5,2) > 0. */
export const MIN_FACTOR = 0.01;
export const MAX_FACTOR = 99;

export interface PortionRef {
  unit: PortionUnit;
  /** How many `unit`s make the reference portion (grams when unit = gram). */
  count: number;
  /** Weight of the reference portion, if known. */
  grams: number | null;
}

/** Lower-case, no Vietnamese diacritics, đ → d (search "pho" finds "Phở", NUT-15). */
export function foldText(text: string): string {
  return text.normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/đ/g, 'd').replace(/Đ/g, 'D').toLowerCase();
}

const UNIT_PATTERNS: readonly [RegExp, PortionUnit][] = [
  [/\b(to|large bowls?)\b/, 'largeBowl'],
  [/\b(bat|chen|bowls?)\b/, 'bowl'],
  [/\b(dia|plates?)\b/, 'plate'],
  [/\b(coc|ly|cups?|glass(es)?)\b/, 'cup'],
  [/\b(mieng|lat|chiec|cuon|pieces?|slices?)\b/, 'piece'],
  // "2 cái", "1 quả" – only right after a number ("cải" / "quá" fold to the same letters).
  [/^\s*[\d.,½¼¾\/]+\s*(cai|qua|trai)\b/, 'piece'],
  [/\b(phan|servings?|portions?)\b/, 'serving'],
];

const GRAMS_RE = /(\d+(?:[.,]\d+)?)\s*(?:g|gr|gam|gram|grams|ml)\b/g;
const VULGAR: Record<string, number> = { '½': 0.5, '¼': 0.25, '¾': 0.75, '⅓': 1 / 3, '⅔': 2 / 3 };

const toNumber = (s: string): number => Number(s.replace(',', '.'));

/** Leading amount: "1", "1,5", "1.5", "½", "1½", "1/2", "nửa". */
function leadingCount(folded: string): number | null {
  const s = folded.trim();
  const frac = /^(\d+)\s*\/\s*(\d+)/.exec(s);
  if (frac) {
    const d = Number(frac[2]);
    return d > 0 ? Number(frac[1]) / d : null;
  }
  const m = /^(\d+(?:[.,]\d+)?)?\s*([½¼¾⅓⅔])?/.exec(s);
  if (m && (m[1] || m[2])) return (m[1] ? toNumber(m[1]) : 0) + (m[2] ? (VULGAR[m[2]] ?? 0) : 0);
  if (/^(nua|half)\b/.test(s)) return 0.5;
  return null;
}

/**
 * Reads an AI / user portion text such as "1 tô vừa (~550 g)", "2 muỗng canh", "1 ly 500 ml",
 * "150 g", "1 bowl". Unknown parts are `null`.
 */
export function parsePortionText(text: string | null | undefined): {
  count: number | null;
  unit: PortionUnit | null;
  grams: number | null;
} {
  if (!text || !text.trim()) return { count: null, unit: null, grams: null };
  const folded = foldText(text);
  let grams: number | null = null;
  for (const m of folded.matchAll(GRAMS_RE)) grams = toNumber(m[1]!);
  if (grams != null && !(grams > 0)) grams = null;
  let count = leadingCount(folded);
  if (count != null && !(count > 0)) count = null;
  let unit: PortionUnit | null = null;
  for (const [re, u] of UNIT_PATTERNS) {
    if (re.test(folded)) {
      unit = u;
      break;
    }
  }
  if (!unit && grams != null && /^[\s~≈]*\d+(?:[.,]\d+)?\s*(?:g|gr|gam|gram|grams|ml)\b/.test(folded)) {
    unit = 'gram';
    count = grams;
  }
  return { count, unit, grams };
}

/**
 * The reference portion (factor 1) of an item whose portion text describes `quantity` times it.
 * `aiGrams` = the AI's `grams` for that text (when the text itself has no weight).
 */
export function portionRef(
  text: string | null | undefined,
  options: { quantity?: number | null; aiGrams?: number | null } = {},
): PortionRef {
  const q = options.quantity != null && options.quantity > 0 ? options.quantity : 1;
  const p = parsePortionText(text);
  if (!text || !text.trim()) return { unit: 'serving', count: 1, grams: null };
  const grams = p.grams ?? (options.aiGrams != null && options.aiGrams > 0 ? options.aiGrams : null);
  const unit = p.unit ?? 'serving';
  // An unknown unit ("2 muỗng canh") makes the whole text one serving.
  const count = unit === 'gram' ? (grams ?? p.count ?? 1) : p.unit ? (p.count ?? 1) : 1;
  return { unit, count: count / q, grams: grams != null ? grams / q : null };
}

/** Units offered for a reference: every unit when its weight is known, else only its own unit. */
export function availableUnits(ref: PortionRef): PortionUnit[] {
  if (ref.grams == null) return [ref.unit];
  return PORTION_UNITS.filter((u) => u !== 'serving' || ref.unit === 'serving');
}

/** Grams in one `unit` for this dish (`null` = unknown). */
export function gramsPerUnit(unit: PortionUnit, ref: PortionRef): number | null {
  if (unit === 'gram') return 1;
  if (unit === ref.unit) return ref.grams != null ? ref.grams / ref.count : null;
  if (unit === 'serving') return ref.grams;
  return DEFAULT_UNIT_GRAMS[unit];
}

/** Portion factor (relative to the reference) for `amount` of `unit`. */
export function factorFor(unit: PortionUnit, amount: number, ref: PortionRef): number {
  if (unit === ref.unit) return amount / ref.count;
  const g = gramsPerUnit(unit, ref);
  if (g == null || ref.grams == null || ref.grams <= 0) return amount;
  return (amount * g) / ref.grams;
}

/** Amount of `unit` that equals `factor` times the reference. */
export function amountFor(unit: PortionUnit, factor: number, ref: PortionRef): number {
  if (unit === ref.unit) return factor * ref.count;
  const g = gramsPerUnit(unit, ref);
  if (g == null || ref.grams == null) return factor;
  return (factor * ref.grams) / g;
}

/** Grams eaten at `factor` (null when unknown). */
export function gramsFor(factor: number, ref: PortionRef): number | null {
  return ref.grams != null ? factor * ref.grams : null;
}

/** True when `amount` sits on the ½-unit grid (otherwise it is shown as "≈ 1,3"). */
export function onHalfGrid(amount: number): boolean {
  return Math.abs(amount * 2 - Math.round(amount * 2)) < 0.02;
}

/** Stepper −/+: whole 10 g for grams, otherwise the previous / next ½ unit. */
export function stepAmount(unit: PortionUnit, amount: number, direction: 1 | -1): number {
  if (unit === 'gram') {
    const next =
      direction > 0
        ? Math.floor(amount / GRAM_STEP + 1e-6) * GRAM_STEP + GRAM_STEP
        : Math.ceil(amount / GRAM_STEP - 1e-6) * GRAM_STEP - GRAM_STEP;
    return Math.min(MAX_GRAMS, Math.max(MIN_GRAMS, next));
  }
  const next = direction > 0 ? Math.floor(amount * 2 + 0.02) / 2 + 0.5 : Math.ceil(amount * 2 - 0.02) / 2 - 0.5;
  return Math.min(MAX_UNITS, Math.max(MIN_UNITS, next));
}

export function canStep(unit: PortionUnit, amount: number, direction: 1 | -1): boolean {
  const next = stepAmount(unit, amount, direction);
  return direction > 0 ? next > amount + 1e-6 : next < amount - 1e-6;
}

/** Quick-pick amounts in `unit`: ½ · 1 · 1½ · 2 units, or those multiples of the reference in grams. */
export function quickAmounts(unit: PortionUnit, ref: PortionRef): number[] {
  if (unit !== 'gram') return [...QUICK_AMOUNTS];
  const base = ref.grams ?? 100;
  return QUICK_AMOUNTS.map((m) => Math.round(m * base));
}

/** "½", "1", "1½", "2", "1,3" (`decimal` = the locale's separator). Grams are rounded. */
export function formatAmount(amount: number, unit: PortionUnit, decimal = ','): string {
  if (unit === 'gram') return String(Math.round(amount));
  const r = Math.round(amount * 100) / 100;
  if (onHalfGrid(r)) {
    const halves = Math.round(r * 2);
    const whole = Math.floor(halves / 2);
    return halves % 2 === 1 ? `${whole || ''}½` : String(whole);
  }
  return String(Math.round(r * 10) / 10).replace('.', decimal);
}

/** Clamp a factor to what `meal_items.quantity` (numeric(5,2) > 0) can store. */
export function storableFactor(factor: number): number {
  const f = Number.isFinite(factor) ? factor : 1;
  return Math.min(MAX_FACTOR, Math.max(MIN_FACTOR, Math.round(f * 100) / 100));
}

/**
 * Portion text saved with the item, e.g. "1½ đĩa (≈ 570 g)" or "200 g". `unitLabel` returns the
 * translated unit for an amount (plural-aware).
 */
export function portionTextFor(
  unit: PortionUnit,
  amount: number,
  ref: PortionRef,
  unitLabel: (unit: PortionUnit, amount: number) => string,
  decimal = ',',
): string {
  if (unit === 'gram') return `${Math.round(amount)} ${unitLabel('gram', amount)}`;
  const grams = gramsFor(factorFor(unit, amount, ref), ref);
  const text = `${onHalfGrid(amount) ? '' : '≈ '}${formatAmount(amount, unit, decimal)} ${unitLabel(unit, amount)}`;
  return grams != null ? `${text} (≈ ${Math.round(grams)} g)` : text;
}
