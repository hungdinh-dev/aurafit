import { StyleSheet, View } from 'react-native';

import { Text, spacing } from '@/ui';

/** Headline number of a Tiến độ part ("73,8") with its unit and context in small text beside it. */
export function BigNumber({ value, unit }: { value: string; unit: string }) {
  return (
    <View style={styles.row} accessible accessibilityLabel={`${value} ${unit}`}>
      <Text variant="metricLarge" style={styles.value}>
        {value}
      </Text>
      <Text variant="subheadline" color="secondary" style={styles.unit}>
        {unit}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'baseline', gap: spacing.sm },
  value: { fontSize: 44, lineHeight: 50 },
  unit: { flex: 1, minWidth: 0 },
});
