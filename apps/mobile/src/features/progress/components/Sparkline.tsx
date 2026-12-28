import { View } from 'react-native';
import Svg, { Polyline } from 'react-native-svg';

/** Tiny trend line for list rows. */
export function Sparkline({ values, color, width = 64, height = 26 }: { values: readonly number[]; color: string; width?: number; height?: number }) {
  if (values.length < 2) return <View style={{ width, height }} />;
  const min = Math.min(...values);
  const max = Math.max(...values);
  const span = Math.max(0.001, max - min);
  const pts = values.map((v, i) => `${(i / (values.length - 1)) * (width - 4) + 2},${2 + (1 - (v - min) / span) * (height - 4)}`);
  return (
    <View style={{ width, height }} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      <Svg width={width} height={height}>
        <Polyline points={pts.join(' ')} fill="none" stroke={color} strokeWidth={2} strokeLinejoin="round" strokeLinecap="round" />
      </Svg>
    </View>
  );
}
