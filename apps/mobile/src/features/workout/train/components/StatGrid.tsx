/**
 * Six training numbers of the last 30 days (WRK-25 FR-2, laid out as in board TD1 – PRG-11): a 3 × 2
 * grid straight on the page, no tiles. Numbers roll on mount. Each opens its detail sheet, which also
 * shows the change against the 30 days before; screen readers hear it here.
 */
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { PressScale, RollingNumber, SkeletonText, Text, spacing, staggerDelay } from '@/ui';

export type SheetKind = 'workouts' | 'sets' | 'volume' | 'hours' | 'kcal' | 'top' | 'weight';

export interface StatItem {
  key: SheetKind;
  /** Formatted value; `null` while loading. "–" when unknown. */
  value: string | null;
  label: string;
  a11y: string;
}

export function StatGrid({ items, onOpen }: { items: readonly StatItem[]; onOpen: (kind: SheetKind) => void }) {
  const { t } = useTranslation('workout');
  return (
    <View style={styles.grid}>
      {items.map((item, i) => (
        <PressScale
          key={item.key}
          accessibilityRole="button"
          accessibilityLabel={item.a11y}
          accessibilityHint={t('train.tile.hint')}
          onPress={() => onOpen(item.key)}
          style={styles.cell}>
          {item.value === null ? (
            <SkeletonText variant="title" width="60%" />
          ) : (
            <RollingNumber value={item.value} variant="title" delay={staggerDelay(i, 60)} />
          )}
          <Text variant="footnote" color="secondary" numberOfLines={2}>
            {item.label}
          </Text>
        </PressScale>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  grid: { flexDirection: 'row', flexWrap: 'wrap', rowGap: spacing.lg },
  cell: { width: '33.333%', minHeight: 48, paddingRight: spacing.sm },
});
