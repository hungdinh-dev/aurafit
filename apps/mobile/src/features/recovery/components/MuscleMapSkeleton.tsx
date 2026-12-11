import { View, type StyleProp, type ViewStyle } from 'react-native';
import Svg, { Path } from 'react-native-svg';

import { SkeletonGroup, useTheme } from '@/ui';

import { FIGURES, FIGURE_ASPECT, type MuscleMapView } from './MuscleMap';

/**
 * First-load placeholder for `MuscleMap`: the same body outline at the same size, drawn in the
 * placeholder colour, so nothing jumps when the coloured figure replaces it. It is one "Loading…"
 * element for screen readers (`SkeletonGroup`).
 */
export function MuscleMapSkeleton({
  view,
  height = 396,
  style,
}: {
  view: MuscleMapView;
  /** Same as the `MuscleMap` it stands in for. */
  height?: number;
  style?: StyleProp<ViewStyle>;
}) {
  const { colors } = useTheme();
  const fig = FIGURES[view];
  const width = Math.round(height * FIGURE_ASPECT);
  return (
    <SkeletonGroup style={style}>
      <View style={{ width, height }}>
        <Svg width={width} height={height} viewBox={fig.viewBox}>
          {fig.paths.map(([, d], i) => (
            <Path key={i} d={d} fill={colors.fill} />
          ))}
        </Svg>
      </View>
    </SkeletonGroup>
  );
}
