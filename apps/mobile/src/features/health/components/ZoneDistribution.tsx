import { health } from '@aurafit/core';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { useFormat } from '@/features/coach/lib/format';
import { Text, spacing, useTheme } from '@/ui';

import { zoneColor } from '../cardioFormat';

const BAR_HEIGHT = 14;

/** Time-in-zone distribution: one stacked bar + a row per zone (colour always paired with text). */
export function ZoneDistribution({
  zoneMin,
  hrMax,
}: {
  zoneMin: Record<health.HrZone, number>;
  hrMax: number;
}) {
  const { t } = useTranslation('health');
  const { colors } = useTheme();
  const f = useFormat();
  const ranges = health.hrZoneRanges(hrMax);
  const total = health.HR_ZONES.reduce((a, z) => a + zoneMin[z], 0);
  const pct = (m: number) => (total > 0 ? Math.round((m / total) * 100) : 0);
  const parts = health.HR_ZONES.filter((z) => zoneMin[z] > 0)
    .map((z) => t('cardio.zones.barPart', { zone: z, minutes: f.num(zoneMin[z]) }))
    .join(', ');

  return (
    <View style={{ gap: spacing.md }}>
      <View
        accessible
        accessibilityRole="image"
        accessibilityLabel={t('cardio.zones.barA11y', { parts })}
        style={[styles.bar, { backgroundColor: colors.fill }]}>
        {health.HR_ZONES.filter((z) => zoneMin[z] > 0).map((z) => (
          <View key={z} style={{ flex: zoneMin[z], backgroundColor: zoneColor(colors, z) }} />
        ))}
      </View>
      {ranges.map((r) => {
        const minutes = zoneMin[r.zone];
        const name = t(`cardio.zones.name.z${r.zone}`);
        return (
          <View
            key={r.zone}
            accessible
            accessibilityLabel={t('cardio.zones.rowA11y', {
              zone: r.zone,
              name,
              min: r.minBpm,
              max: r.maxBpm,
              minutes: f.num(minutes),
              percent: pct(minutes),
            })}
            style={styles.row}>
            <View style={[styles.dot, { backgroundColor: zoneColor(colors, r.zone) }]} />
            <View style={styles.texts}>
              <Text variant="subheadline" weight="600">
                {t('cardio.zones.zone', { zone: r.zone })} · {name}
              </Text>
              <Text variant="caption" color="secondary">
                {t('cardio.zones.range', { min: r.minBpm, max: r.maxBpm })}
              </Text>
            </View>
            <View style={styles.values}>
              <Text variant="subheadline" weight="600">
                {t('cardio.zones.minutes', { value: f.num(minutes) })}
              </Text>
              <Text variant="caption" color="secondary">
                {pct(minutes)}%
              </Text>
            </View>
          </View>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  bar: { flexDirection: 'row', height: BAR_HEIGHT, borderRadius: BAR_HEIGHT / 2, overflow: 'hidden', gap: 2 },
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, minHeight: 40 },
  dot: { width: 12, height: 12, borderRadius: 6 },
  texts: { flex: 1, gap: 2 },
  values: { alignItems: 'flex-end', gap: 2 },
});
