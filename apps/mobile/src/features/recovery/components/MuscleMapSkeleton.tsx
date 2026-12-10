import { workout } from '@aurafit/core';
import { StyleSheet, View, type DimensionValue } from 'react-native';

import { MIN_TOUCH, Skeleton, SkeletonGroup, SkeletonText, radii, spacing, useTheme } from '@/ui';

import { musclesForView, type MuscleMapView } from './MuscleMap';

// Varied label widths so the rows don't look like a barcode.
const LABEL_WIDTHS: DimensionValue[] = ['80%', '62%', '90%', '70%'];

/** First-load placeholder with the same rows and head tiles as `MuscleMap` (no layout jump). */
export function MuscleMapSkeleton({ view, muscles }: { view: MuscleMapView; muscles?: readonly workout.MuscleCode[] }) {
  const { colors } = useTheme();
  const list = muscles ?? musclesForView(view);
  return (
    <SkeletonGroup style={[styles.body, { backgroundColor: colors.surfaceNested }]}>
      {list.map((muscle, i) => (
        <View key={muscle} style={styles.row}>
          <SkeletonText variant="caption" width={LABEL_WIDTHS[i % LABEL_WIDTHS.length]} style={styles.label} />
          <View style={styles.tiles}>
            {workout.MUSCLE_HEADS_BY_MUSCLE[muscle].map((head) => (
              <View key={head} style={styles.tile}>
                <Skeleton height={MIN_TOUCH} radius={radii.tile} />
              </View>
            ))}
          </View>
        </View>
      ))}
    </SkeletonGroup>
  );
}

const styles = StyleSheet.create({
  body: { borderRadius: radii.inner, padding: spacing.md, gap: spacing.sm },
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  label: { width: 78 },
  tiles: { flex: 1, flexDirection: 'row', gap: spacing.xs },
  tile: { flex: 1 },
});
