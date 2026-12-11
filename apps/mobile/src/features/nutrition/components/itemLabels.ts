import { useMemo } from 'react';
import { useTranslation } from 'react-i18next';

import { useFormat } from '@/features/coach/lib/format';
import { useLanguage } from '@/i18n';

import { builtinFoodIdOf, confidenceLevel, isUserEdited } from '../itemEdit';
import type { PortionUnit } from '../portion';
import type { PortionLabels } from '../tray';

/** Fields of a meal item / draft item the labels need. */
export type LabelledItem = {
  confidence: number | null;
  clarifications: unknown;
  saved_food_id?: string | null;
  barcode?: string | null;
};

/** Translated portion-unit names, decimal separator and the per-item source badge. */
export function useItemLabels() {
  const { t } = useTranslation('nutrition');
  const f = useFormat();
  const decimal = f.locale === 'vi-VN' ? ',' : '.';

  /** "đĩa" / "plates" – plural-aware; ½ reads as one ("½ bowl", not "½ bowls"). */
  const unitLabel = (unit: PortionUnit, amount: number) => t(`units.${unit}`, { count: amount > 1 ? amount : 1 });

  /** "AI: Vừa", "Bạn đã sửa", "Món của tôi", "Mã vạch", "Ước tính" (built-in food) – or null. */
  const badge = (item: LabelledItem): string | null => {
    if (isUserEdited(item.clarifications)) return t('confidence.user');
    if (item.barcode) return t('confidence.barcode');
    if (item.saved_food_id) return t('confidence.mine');
    if (builtinFoodIdOf(item.clarifications)) return t('confidence.builtin');
    const level = confidenceLevel(item.confidence);
    return level ? t(`confidence.${level}`) : null;
  };

  return { unitLabel, badge, decimal };
}

/** Labels for tray / manual-add portion texts: app language, decimal separator, unit names. */
export function usePortionLabels(): PortionLabels {
  const [lang] = useLanguage();
  const { t } = useTranslation('nutrition');
  return useMemo(
    () => ({
      lang,
      decimal: lang === 'vi' ? ',' : '.',
      unitLabel: (unit: PortionUnit, amount: number) => t(`units.${unit}`, { count: amount > 1 ? amount : 1 }),
    }),
    [lang, t],
  );
}
