import { nutrition } from '@aurafit/core';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { useFormat } from '@/features/coach/lib/format';
import { ProgressBar, SymbolIcon, Text, spacing, useTheme } from '@/ui';

type Level = nutrition.ExtraLevel;

/**
 * The day's saturated fat / cholesterol / caffeine / alcohol, each with its reference (WHO 10 %
 * energy, personal limit if set, EFSA 400 mg, standard drinks) and how many items had data.
 * Unknown values are said to be unknown, never shown as 0.
 */
export function ExtrasSummary({ summary, compact = false }: { summary: nutrition.ExtraDaySummary; compact?: boolean }) {
  const { t } = useTranslation('nutrition');
  const f = useFormat();
  const coverage = (known: number) => (summary.count > 0 ? t('heart.coverage', { known, count: summary.count }) : null);

  return (
    <View style={styles.stack}>
      <Line
        label={t('heart.satFat')}
        value={
          summary.satFat.known === 0
            ? t('heart.noData')
            : summary.satFat.limitG > 0
              ? t('heart.satFatValue', { g: f.num(summary.satFat.g, 1), limit: f.num(summary.satFat.limitG, 1) })
              : t('heart.satFatNoLimit', { g: f.num(summary.satFat.g, 1) })
        }
        progress={summary.satFat.limitG > 0 && summary.satFat.known > 0 ? summary.satFat.g / summary.satFat.limitG : null}
        level={summary.satFat.known > 0 ? summary.satFat.level : 'none'}
        note={compact ? null : coverage(summary.satFat.known)}
      />
      <Line
        label={t('heart.cholesterol')}
        value={
          summary.cholesterol.known === 0
            ? t('heart.noData')
            : summary.cholesterol.limitMg != null
              ? t('heart.cholLimitValue', { mg: f.num(summary.cholesterol.mg), limit: f.num(summary.cholesterol.limitMg) })
              : t('heart.cholValue', { mg: f.num(summary.cholesterol.mg) })
        }
        progress={
          summary.cholesterol.limitMg != null && summary.cholesterol.known > 0
            ? summary.cholesterol.mg / summary.cholesterol.limitMg
            : null
        }
        level={summary.cholesterol.known > 0 ? summary.cholesterol.level : 'none'}
        note={compact ? null : coverage(summary.cholesterol.known)}
      />
      <Line
        label={t('heart.caffeine')}
        value={
          summary.caffeine.known === 0
            ? t('heart.noData')
            : t('heart.caffeineValue', { mg: f.num(summary.caffeine.mg), limit: f.num(summary.caffeine.limitMg) })
        }
        progress={summary.caffeine.known > 0 ? summary.caffeine.mg / summary.caffeine.limitMg : null}
        level={summary.caffeine.known > 0 ? summary.caffeine.level : 'none'}
        note={compact ? null : coverage(summary.caffeine.known)}
      />
      <Line
        label={t('heart.alcohol')}
        value={
          summary.alcohol.known === 0
            ? t('heart.noData')
            : t('heart.alcoholValue', { drinks: f.num(summary.alcohol.drinks, 1), g: f.num(summary.alcohol.g, 1) })
        }
        progress={null}
        level="none"
        note={compact ? null : coverage(summary.alcohol.known)}
      />
    </View>
  );
}

function Line({
  label,
  value,
  progress,
  level,
  note,
}: {
  label: string;
  value: string;
  progress: number | null;
  level: Level;
  note: string | null;
}) {
  const { t } = useTranslation('nutrition');
  const { colors } = useTheme();
  const color = level === 'over' ? colors.destructive : level === 'near' ? colors.warning : colors.tint;
  const levelText = level === 'none' ? null : t(`heart.level.${level}`);
  return (
    <View style={styles.line} accessible accessibilityLabel={[label, value, levelText, note].filter(Boolean).join(', ')}>
      <View style={styles.head}>
        <Text variant="subheadline" style={styles.flex}>
          {label}
        </Text>
        {level === 'over' || level === 'near' ? (
          <SymbolIcon name="exclamationmark.triangle.fill" size={13} color={level === 'over' ? 'destructive' : 'warning'} />
        ) : null}
        <Text variant="subheadline" weight="600">
          {value}
        </Text>
      </View>
      {progress != null ? (
        <ProgressBar progress={Math.min(1, progress)} color={color} height={5} accessibilityLabel={value} />
      ) : null}
      {note ? (
        <Text variant="caption" color="secondary">
          {note}
        </Text>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  stack: { gap: spacing.md },
  line: { gap: 4 },
  head: { flexDirection: 'row', alignItems: 'center', gap: spacing.xs },
  flex: { flex: 1 },
});
