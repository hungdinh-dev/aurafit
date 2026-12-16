import type { nutrition } from '@aurafit/core';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { useFormat } from '@/features/coach/lib/format';
import { Card, Text, spacing, useTheme } from '@/ui';

export type NutrientSummaryProps = {
  nutrients: nutrition.Nutrients;
  /** Line under the kcal on the right ("Còn 1.250 kcal hôm nay"). */
  note?: string | null;
  /** Color of `note` (e.g. warning when over). */
  noteColor?: string;
  /** Show fiber / sugar / sodium under the macros. */
  details?: boolean;
  missing?: readonly string[];
  accessibilityLabel: string;
};

/** Live kcal + protein / carb / fat preview (portion editor, quick add, tray totals). */
export function NutrientSummary({ nutrients: n, note, noteColor, details, missing, accessibilityLabel }: NutrientSummaryProps) {
  const { t } = useTranslation(['nutrition', 'today']);
  const { colors } = useTheme();
  const f = useFormat();
  const macros = [
    ['protein', n.protein_g, colors.data.protein],
    ['carb', n.carb_g, colors.data.carb],
    ['fat', n.fat_g, colors.data.fat],
  ] as const;
  const formatMacro = (key: string, grams: number) =>
    missing?.includes(key + '_g') ? '—' : t('nutrition:grams', { g: f.num(grams, 1) });
  const summary = [
    t('nutrition:kcalValue', { kcal: f.num(n.kcal) }),
    ...macros.map(([key, g]) => `${t(`today:macros.${key}`)} ${formatMacro(key, g)}`),
    note,
  ]
    .filter(Boolean)
    .join(', ');

  return (
    <Card style={styles.card}>
      <View
        accessible
        accessibilityLabel={`${accessibilityLabel}: ${summary}`}
        accessibilityLiveRegion="polite"
        style={styles.inner}>
        <View style={styles.kcalRow}>
          <View style={styles.line}>
            <Text variant="metric">{f.num(n.kcal)}</Text>
            <Text variant="subheadline" color="secondary">
              {t('nutrition:kcal')}
            </Text>
          </View>
          {note ? (
            <Text variant="footnote" color={noteColor ?? 'secondary'} align="right" style={styles.flex}>
              {note}
            </Text>
          ) : null}
        </View>
        <View style={styles.macros}>
          {macros.map(([key, g, color]) => (
            <View key={key} style={styles.macro}>
              <View style={styles.macroName}>
                <View style={[styles.dot, { backgroundColor: color }]} />
                <Text variant="caption" color="secondary" numberOfLines={1}>
                  {t(`today:macros.${key}`)}
                </Text>
              </View>
              <Text variant="headline">{formatMacro(key, g)}</Text>
            </View>
          ))}
        </View>
        {details ? (
          <Text variant="footnote" color="secondary">
            {t('nutrition:portion.details', {
              fiber: missing?.includes('fiber_g') ? '—' : f.num(n.fiber_g, 1),
              sugar: missing?.includes('sugar_g') ? '—' : f.num(n.sugar_g, 1),
              sodium: missing?.includes('sodium_mg') ? '—' : f.num(n.sodium_mg),
            })}
          </Text>
        ) : null}
      </View>
    </Card>
  );
}

const styles = StyleSheet.create({
  card: { padding: spacing.lg },
  inner: { gap: spacing.md },
  flex: { flex: 1 },
  kcalRow: { flexDirection: 'row', alignItems: 'flex-end', gap: spacing.md },
  line: { flexDirection: 'row', alignItems: 'baseline', gap: spacing.xs },
  macros: { flexDirection: 'row', gap: spacing.md },
  macro: { flex: 1, gap: 2 },
  macroName: { flexDirection: 'row', alignItems: 'center', gap: spacing.xs },
  dot: { width: 8, height: 8, borderRadius: 4 },
});
