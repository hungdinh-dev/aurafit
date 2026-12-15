import { nutrition } from '@aurafit/core';
import type { TFunction } from 'i18next';

type T = TFunction<['mealplan', 'common']>;

/**
 * Display helpers for the meal plan screens: dish names in the app language, amounts with
 * quarters ("¾ tô", "1½ phần"), market units ("2 quả", "1 bó") and money ("150.000 ₫").
 */

export type Lang = 'vi' | 'en';

/** "¾", "1½", "2", "1,2" – quarters and halves as fractions, else up to one decimal. */
export function qtyText(n: number, decimal: string): string {
  if (!Number.isFinite(n) || n <= 0) return '0';
  const r = Math.round(n * 4) / 4;
  if (Math.abs(r - n) < 0.01) {
    const whole = Math.floor(r);
    const frac = r - whole;
    const f = frac === 0.25 ? '¼' : frac === 0.5 ? '½' : frac === 0.75 ? '¾' : '';
    return `${whole > 0 || !f ? whole : ''}${f}`;
  }
  return String(Math.round(n * 10) / 10).replace('.', decimal);
}

export function dishName(dish: Pick<nutrition.PlanDish, 'name' | 'nameEn'>, lang: Lang): string {
  return lang === 'en' ? dish.nameEn : dish.name;
}

/** Name of a planned dish, or of an unknown reference (old data) as its id. */
export function refName(ref: nutrition.DishRef, lang: Lang): string {
  const dish = nutrition.planDish(ref);
  return dish ? dishName(dish, lang) : ref.id;
}

/**
 * Amount of a planned dish: built-in foods in their serving unit ("¾ tô (≈ 410 g)", "150 g"),
 * recipes in servings ("1½ phần").
 */
export function servingsText(ref: nutrition.DishRef, servings: number, t: T, lang: Lang): string {
  const decimal = lang === 'en' ? '.' : ',';
  if (ref.kind === 'food') {
    const food = nutrition.builtinFoodById(ref.id);
    if (food) {
      const s = food.serving;
      if (nutrition.isWeightServing(s)) return `${Math.round(servings * s.qty)} ${s.unit.trim()}`;
      const qty = servings * s.qty;
      const unit = nutrition.servingUnitLabel(s, qty, lang);
      const grams = s.grams > 0 ? ` (≈ ${nutrition.weightText(servings * s.grams, s.liquid)})` : '';
      return `${qtyText(qty, decimal)} ${unit}${grams}`;
    }
  }
  return t('mealplan:units.servings', { count: servings, qty: qtyText(servings, decimal) });
}

/** "2 quả", "1½ bó", "2 thìa canh". */
export function marketText(amount: nutrition.MarketAmount, t: T, lang: Lang): string {
  const qty = qtyText(amount.qty, lang === 'en' ? '.' : ',');
  // A fraction of one is still singular in English ("½ head", not "½ heads").
  return t(`mealplan:market.${amount.unit}`, { count: amount.qty <= 1 ? 1 : amount.qty, qty });
}

/** "275 g", "1,2 kg", "400 ml". */
export function weightText(grams: number, liquid: boolean, lang: Lang): string {
  const decimal = lang === 'en' ? '.' : ',';
  if (grams >= 1000) return `${String(Math.round(grams / 100) / 10).replace('.', decimal)} ${liquid ? 'l' : 'kg'}`;
  return `${Math.round(grams)} ${liquid ? 'ml' : 'g'}`;
}

/** "150.000 ₫" (vi) / "₫150,000" style kept as "150,000 ₫" (en) – rounded to 1 000 ₫. */
export function moneyText(vnd: number, lang: Lang): string {
  const n = Math.round(vnd / 1000) * 1000;
  return `${new Intl.NumberFormat(lang === 'en' ? 'en-US' : 'vi-VN').format(n)} ₫`;
}

/** Signed percent: "+3 %", "−2 %", "0 %". */
export function pctText(fraction: number, lang: Lang): string {
  const r = Math.round(fraction * 100);
  const sep = lang === 'vi' ? ' ' : '';
  if (r === 0) return `0${sep}%`;
  return `${r > 0 ? '+' : '−'}${Math.abs(r)}${sep}%`;
}

/** Signed number: "+12", "−5", "0". */
export function signed(n: number): string {
  const r = Math.round(n);
  return r === 0 ? '0' : `${r > 0 ? '+' : '−'}${Math.abs(r)}`;
}

/** i18n keys of the week's day chips, Monday first (index = position in `planWeekDates`). */
export const WEEKDAY_KEYS = ['weekdays.0', 'weekdays.1', 'weekdays.2', 'weekdays.3', 'weekdays.4', 'weekdays.5', 'weekdays.6'] as const;
