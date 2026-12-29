import { StyleSheet, View } from 'react-native';

import { Text, spacing } from '@/ui';

import { useCalendarTones } from '../tones';
import type { CalendarLabels } from '../useCalendarLabels';

const TONES = ['done', 'planned', 'missed', 'note'] as const;

/** What the colours mean, and the dashed edge when a session has one. */
export function Legend({ hasNotes, hasEstimated, labels }: { hasNotes: boolean; hasEstimated: boolean; labels: CalendarLabels }) {
  const { t } = labels;
  const tones = useCalendarTones();
  const items = [
    ...TONES.filter((name) => hasNotes || name !== 'note').map((name) => ({ key: name, swatch: { backgroundColor: tones[name].edge } })),
    ...(hasEstimated ? [{ key: 'estimated' as const, swatch: [styles.dashed, { borderColor: tones.planned.edge }] }] : []),
  ];
  return (
    <View style={styles.legend} role="group" aria-label={t('legend.title')}>
      {items.map(({ key, swatch }) => (
        <View key={key} style={styles.item}>
          <View style={[styles.swatch, swatch]} />
          <Text variant="footnote" color="secondary" style={styles.label}>
            {t(`legend.${key}`)}
          </Text>
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  legend: { flexDirection: 'row', flexWrap: 'wrap', rowGap: 6, columnGap: 14, paddingHorizontal: spacing.xs },
  item: { flexDirection: 'row', alignItems: 'center', gap: 6, maxWidth: '100%' },
  label: { flexShrink: 1 },
  swatch: { width: 10, height: 10, borderRadius: 3 },
  dashed: { borderWidth: 1, borderStyle: 'dashed' },
});
