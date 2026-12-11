/**
 * Serving sizes of manually logged foods ("1 tô", "100 g", "1 ổ", "1 ly"): display text for an
 * amount of servings or grams, and the portion factor (`meal_items.quantity`) behind it.
 */
import type { ServingSize } from './foodDb';

const WEIGHT_UNITS = new Set(['g', 'gr', 'gram', 'grams', 'ml']);

/** True for a serving counted in grams / ml ("100 g") – such foods only offer a weight amount. */
export function isWeightServing(serving: Pick<ServingSize, 'unit'>): boolean {
  return WEIGHT_UNITS.has(serving.unit.trim().toLowerCase());
}

/** "½", "1", "1½", "2", "1,25" (halves as ½, otherwise ≤ 2 decimals with `decimal`). */
export function formatQty(n: number, decimal = ','): string {
  if (!Number.isFinite(n)) return '0';
  const r = Math.round(n * 100) / 100;
  const halves = r * 2;
  if (Math.abs(halves - Math.round(halves)) < 1e-9) {
    const h = Math.round(halves);
    const whole = Math.floor(h / 2);
    return h % 2 === 1 ? `${whole || ''}½` : String(whole);
  }
  return String(r).replace('.', decimal);
}

/** English plural of a unit ("bowl" → "bowls", "glass" → "glasses"); abbreviations stay. */
export function pluralizeEn(unit: string): string {
  if (!unit || /^(g|ml|tbsp|tsp|oz|kg)$/i.test(unit)) return unit;
  // "small bowl" → "small bowls": only the last word changes.
  if (/(s|x|z|ch|sh)$/i.test(unit)) return `${unit}es`;
  return `${unit}s`;
}

/** Unit word for `amount` units in `lang` ("tô" · "bowls"). */
export function servingUnitLabel(serving: ServingSize, amount: number, lang: 'vi' | 'en' = 'vi'): string {
  if (lang === 'vi' || !serving.unitEn) return serving.unit;
  return amount > 1 ? pluralizeEn(serving.unitEn) : serving.unitEn;
}

/** "250 ml" / "180 g". */
export function weightText(grams: number, liquid = false): string {
  return `${Math.round(grams)} ${liquid ? 'ml' : 'g'}`;
}

export interface ServingTextOptions {
  lang?: 'vi' | 'en';
  /** Decimal separator of the UI language (vi ",", en "."). */
  decimal?: string;
}

/**
 * `servings` servings as text: "1½ tô (≈ 825 g)", "2 eggs", "150 g", "1 phần".
 * Weight servings ("100 g") print the total weight only.
 */
export function servingText(serving: ServingSize, servings: number, options: ServingTextOptions = {}): string {
  const lang = options.lang ?? 'vi';
  const total = servings * serving.qty;
  if (isWeightServing(serving)) return `${Math.round(total)} ${serving.unit.trim()}`;
  const unit = servingUnitLabel(serving, total, lang);
  const qty = formatQty(total, options.decimal ?? (lang === 'en' ? '.' : ','));
  const weight = serving.grams != null && serving.grams > 0 ? ` (≈ ${weightText(servings * serving.grams, serving.liquid)})` : '';
  return `${qty} ${unit}${weight}`;
}

/** Portion factor (servings) for a weight in grams; null when the serving weight is unknown. */
export function servingsForGrams(serving: Pick<ServingSize, 'grams'>, grams: number): number | null {
  if (serving.grams == null || !(serving.grams > 0) || !Number.isFinite(grams)) return null;
  return grams / serving.grams;
}
