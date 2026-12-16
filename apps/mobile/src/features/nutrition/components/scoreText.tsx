import type { nutrition } from '@aurafit/core';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { useFormat } from '@/features/coach/lib/format';
import { useTheme, type Theme } from '@/ui';

import type { TrayItem } from '../tray';

/** Text color of a score band (Tốt green, Khá / Trung bình amber, Nên hạn chế red). */
export function bandColor(band: nutrition.ScoreBand, colors: Theme['colors']): string {
  return band === 'good' ? colors.success : band === 'limit' ? colors.destructive : colors.warning;
}

/** Sentences about a score, shared by the score card (90) and "Vì sao" (91). */
export function useScoreText() {
  const { t } = useTranslation('nutrition');
  const f = useFormat();
  const nutrientList = (keys: readonly nutrition.ScoreNutrient[]) => keys.map((k) => t(`score.nutrients.${k}`)).join(', ');
  const short = (r: nutrition.ScoreReason) => t(`score.short.${r.key}`, { v: f.num(r.value) });
  return {
    nutrientList,
    /** "Nguyên bản, ít dầu, nhiều đạm. Bị trừ vì béo bão hoà chiếm 18 % năng lượng." */
    summary(score: nutrition.FoodScore): string {
      const plus = [
        t(`score.processing.${score.profile.processing}`).split(' (')[0],
        score.profile.cooking ? t(`score.cookingShort.${score.profile.cooking}`) : null,
        ...score.reasons.filter((r) => r.points > 0).map(short),
      ].filter(Boolean);
      const minus = score.reasons.filter((r) => r.points < 0).sort((a, b) => a.points - b.points).map(short);
      return [
        plus.length ? t('score.summaryPlus', { parts: plus.join(', ') }) : null,
        minus.length ? t('score.summaryMinus', { parts: minus.join(', ') }) : null,
      ]
        .filter(Boolean)
        .join(' ');
    },
    /** The nutrients without which there is no score (protein, sodium) that this food lacks. */
    missingFor(item: TrayItem): nutrition.ScoreNutrient[] {
      const missing = item.food.missing ?? [];
      return (['protein_g', 'sodium_mg'] as const).filter((k) => missing.includes(k));
    },
  };
}

/** Four band segments (0–39, 40–59, 60–79, 80–100) with a marker at the score. Decorative. */
export function ScoreBar({ total, band }: { total: number; band: nutrition.ScoreBand }) {
  const { colors } = useTheme();
  const order: nutrition.ScoreBand[] = ['limit', 'average', 'fair', 'good'];
  return (
    <View style={styles.bar} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      {order.map((b, i) => (
        <View key={b} style={[styles.seg, { flex: i === 0 ? 40 : 20, backgroundColor: b === band ? bandColor(b, colors) : colors.fill }]} />
      ))}
      <View style={[styles.marker, { left: `${Math.min(99, Math.max(0, total))}%`, backgroundColor: colors.label }]} />
    </View>
  );
}

const styles = StyleSheet.create({
  bar: { flexDirection: 'row', gap: 3, height: 6, marginVertical: 4 },
  seg: { borderRadius: 3 },
  marker: { position: 'absolute', top: -4, width: 3, height: 14, borderRadius: 2 },
});
