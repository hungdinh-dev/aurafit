/**
 * A small body figure with the given muscles lit (primary full tint, secondary half tint), used as
 * the icon of a muscle-group filter and of an exercise row so the user can see the target at a
 * glance. Decorative: the label next to it always names the group / muscles.
 */
import { workout } from '@aurafit/core';
import { memo, useMemo } from 'react';

import { MuscleMap, type MuscleMapValue } from '@/features/recovery/components/MuscleMap';
import { useTheme } from '@/ui';

import { viewForMuscles } from '../library';

export interface MuscleThumbProps {
  primary: readonly workout.MuscleCode[];
  secondary?: readonly workout.MuscleCode[];
  height?: number;
  /** Tint override, e.g. the on-tint colour inside a selected chip. */
  color?: string;
}

export const MuscleThumb = memo(function MuscleThumb({ primary, secondary = [], height = 44, color }: MuscleThumbProps) {
  const { colors } = useTheme();
  const main = color ?? colors.tint;
  const { values, muscles } = useMemo(() => {
    const out: Partial<Record<workout.MuscleHeadCode, MuscleMapValue>> = {};
    for (const m of secondary) {
      for (const h of workout.MUSCLE_HEADS_BY_MUSCLE[m]) out[h] = { percent: 50, color: `${main}88` };
    }
    for (const m of primary) {
      for (const h of workout.MUSCLE_HEADS_BY_MUSCLE[m]) out[h] = { percent: 100, color: main };
    }
    return { values: out, muscles: [...primary, ...secondary] };
  }, [primary, secondary, main]);

  return <MuscleMap view={viewForMuscles(primary)} values={values} muscles={muscles} pick="max" height={height} />;
});
