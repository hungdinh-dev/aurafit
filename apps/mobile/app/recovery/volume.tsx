import { workout } from '@aurafit/core';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, StyleSheet, View } from 'react-native';

import { Legend } from '@/features/recovery/components/Legend';
import { useWeeklyVolume, useZoneColors } from '@/features/recovery/useRecovery';
import { useCatalogNames } from '@/features/workout/catalog';
import { ErrorCard, PushedHeader } from '@/features/workout/components/common';
import { formatShortDate } from '@/features/workout/format';
import { useWorkoutFormat } from '@/features/workout/useFormat';
import {
  Card,
  FadeIn,
  MIN_TOUCH,
  Screen,
  Skeleton,
  SkeletonGroup,
  SkeletonText,
  Text,
  haptics,
  radii,
  spacing,
  useTheme,
} from '@/ui';

const ZONES: readonly workout.VolumeZone[] = ['below_stimulus', 'effective', 'overload_risk'];
/** Bar scale (sets/week) – matches the mockup axis 0–30. */
const SCALE_MAX = 30;
/** Muscle-name widths of the loading rows (varied so they don't look like a barcode). */
const NAME_WIDTHS = ['80%', '60%', '90%', '70%'] as const;

/** Khối lượng tuần – VolumeZones mockup: effective sets per muscle vs 10–20 zones (WRK-13). */
export default function VolumeZonesScreen() {
  const { t } = useTranslation('workout');
  const { colors } = useTheme();
  const zoneColors = useZoneColors();
  const names = useCatalogNames();
  const fmt = useWorkoutFormat();
  const { volume, range, isLoading, isError, refetch } = useWeeklyVolume();
  const rows = workout.assessWeek(volume);
  const [selected, setSelected] = useState<workout.MuscleCode>('chest');
  const sel = rows.find((r) => r.muscle === selected) ?? rows[0]!;
  // Zone colour as text: only on `surface` are all three ≥ 4.5:1 in light mode (carb 5.3 · accent text
  // 6.5 · warning 5.2; on `surfaceNested` carb and warning drop to ~4.2), so the tip sits on a plain card.
  const tipColor = sel.zone === 'effective' ? 'tint' : zoneColors[sel.zone];

  return (
    <Screen
      title={t('volume.title')}
      eyebrow={t('volume.subtitle', {
        range: `${formatShortDate(range.from, fmt.language)} – ${formatShortDate(range.to, fmt.language)}`,
      })}>
      <PushedHeader />
      {isError ? <ErrorCard onRetry={refetch} /> : null}
      <Legend items={ZONES.map((z) => ({ key: z, color: zoneColors[z], label: t(`volume.zone.${z}`) }))} />

      <Card style={{ gap: spacing.xs }}>
        {isLoading ? (
          <SkeletonGroup style={{ gap: spacing.xs }}>
            {rows.map((r, i) => (
              <View key={r.muscle} style={styles.row}>
                <View style={styles.name}>
                  <SkeletonText variant="footnote" width={NAME_WIDTHS[i % NAME_WIDTHS.length]} />
                </View>
                <View style={styles.flex}>
                  <Skeleton height={10} radius={5} />
                </View>
                <View style={styles.valueBox}>
                  <SkeletonText variant="footnote" width={24} />
                </View>
              </View>
            ))}
          </SkeletonGroup>
        ) : (
          <FadeIn style={{ gap: spacing.xs }}>
            {rows.map((r) => {
              const name = names.muscle(r.muscle);
              const isSel = r.muscle === selected;
              return (
                <Pressable
                  key={r.muscle}
                  accessibilityRole="button"
                  accessibilityState={{ selected: isSel }}
                  accessibilityLabel={t('volume.rowA11y', { name, sets: fmt.num(r.sets, 1), zone: t(`volume.zone.${r.zone}`) })}
                  onPress={() => {
                    haptics.selection();
                    setSelected(r.muscle);
                  }}
                  style={[styles.row, { backgroundColor: isSel ? colors.surfaceNested : 'transparent' }]}>
                  <Text variant="footnote" style={styles.name} numberOfLines={1}>
                    {name}
                  </Text>
                  <View style={[styles.track, { backgroundColor: colors.fill }]}>
                    <View
                      style={[
                        styles.zone,
                        {
                          left: `${(r.target.setsMin / SCALE_MAX) * 100}%`,
                          width: `${((r.target.setsMax - r.target.setsMin) / SCALE_MAX) * 100}%`,
                          // Target-zone edges on the track: secondaryLabel stays ≥ 3:1 on it in both themes,
                          // also in the selected (nested) row – separatorStrong drops to 2.2 there in light mode.
                          borderColor: colors.secondaryLabel,
                        },
                      ]}
                    />
                    <View
                      style={[
                        styles.bar,
                        { width: `${Math.min(100, (r.sets / SCALE_MAX) * 100)}%`, backgroundColor: zoneColors[r.zone] },
                      ]}
                    />
                  </View>
                  <Text variant="footnote" weight="600" style={styles.value}>
                    {fmt.num(r.sets, 1)}
                  </Text>
                </Pressable>
              );
            })}
          </FadeIn>
        )}
        <View style={styles.axis}>
          {[0, 10, 20, 30].map((n) => (
            <Text key={n} variant="caption" color="tertiary">
              {n}
            </Text>
          ))}
        </View>
      </Card>

      <Card>
        {isLoading ? (
          <SkeletonGroup>
            <SkeletonText lines={2} variant="footnote" />
          </SkeletonGroup>
        ) : (
          <FadeIn>
            <Text variant="footnote" color={tipColor}>
              {t(`volume.tip.${sel.recommendation}`, {
                name: names.muscle(sel.muscle),
                sets: fmt.num(sel.sets, 1),
                max: sel.target.setsMax,
              })}
            </Text>
          </FadeIn>
        )}
      </Card>
      <Text variant="caption" color="tertiary">
        {t('volume.source')}
      </Text>
    </Screen>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, minHeight: MIN_TOUCH, borderRadius: radii.tile, paddingHorizontal: spacing.xs },
  name: { width: 84 },
  track: { flex: 1, height: 10, borderRadius: 5, overflow: 'hidden' },
  zone: { position: 'absolute', top: 0, bottom: 0, borderLeftWidth: 1, borderRightWidth: 1 },
  bar: { height: 10, borderRadius: 5 },
  value: { width: 36, textAlign: 'right' },
  valueBox: { width: 36, alignItems: 'flex-end' },
  flex: { flex: 1 },
  axis: { flexDirection: 'row', justifyContent: 'space-between', marginLeft: 92, marginRight: 44 },
});
