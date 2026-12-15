import { View, type StyleProp, type ViewStyle } from 'react-native';
import Svg, { Path } from 'react-native-svg';

import { useTheme } from '@/ui';

type Pt = [number, number];
type Cubic = [Pt, Pt, Pt, Pt];

/**
 * Flame outline in a 148 × 148 box, as two halves that both start at the bottom centre and end at
 * the tip, so the progress stroke rises up both sides at once (bottom → top). The left half has the
 * small inner tongue. Canvas: H1b "Vận động".
 */
const BOX = 148;
const RIGHT: Cubic[] = [
  [[74, 142], [112.1, 142], [134.5, 128], [134.5, 92]],
  [[134.5, 92], [134.5, 50], [94.2, 28], [74, 6]],
];
const LEFT: Cubic[] = [
  [[74, 142], [35.9, 142], [13.5, 128], [13.5, 92]],
  [[13.5, 92], [13.5, 68], [29.2, 52], [42.6, 42]],
  [[42.6, 42], [44.9, 52], [49.4, 58], [56.1, 60]],
  [[56.1, 60], [53.8, 40], [60.6, 22], [74, 6]],
];

const at = (c: Cubic, t: number): Pt => {
  const u = 1 - t;
  const a = u * u * u;
  const b = 3 * u * u * t;
  const d = 3 * u * t * t;
  const e = t * t * t;
  return [a * c[0][0] + b * c[1][0] + d * c[2][0] + e * c[3][0], a * c[0][1] + b * c[1][1] + d * c[2][1] + e * c[3][1]];
};

/** Arc length by sampling (64 steps a curve is well under 0.1 % off at this size). */
const lengthOf = (curves: Cubic[]): number => {
  let len = 0;
  for (const c of curves) {
    let prev = at(c, 0);
    for (let i = 1; i <= 64; i++) {
      const p = at(c, i / 64);
      len += Math.hypot(p[0] - prev[0], p[1] - prev[1]);
      prev = p;
    }
  }
  return len;
};

const toPath = (curves: Cubic[], k: number): string => {
  const f = (p: Pt) => `${(p[0] * k).toFixed(2)} ${(p[1] * k).toFixed(2)}`;
  const start = curves[0]?.[0] ?? [0, 0];
  return `M${f(start)}` + curves.map((c) => `C${f(c[1])} ${f(c[2])} ${f(c[3])}`).join('');
};

const RIGHT_LEN = lengthOf(RIGHT);
const LEFT_LEN = lengthOf(LEFT);

const clamp01 = (v: number) => (Number.isFinite(v) ? Math.min(1, Math.max(0, v)) : 0);

export type FlameRingProps = {
  /** 0…1 (clamped). The outline fills from the bottom up. */
  progress: number;
  size?: number;
  strokeWidth?: number;
  color?: string;
  trackColor?: string;
  /** Centred content, placed in the flame's wide lower part. */
  children?: React.ReactNode;
  accessibilityLabel?: string;
  style?: StyleProp<ViewStyle>;
};

/** Flame-shaped progress outline (Today "Vận động": kcal burned against the movement target). */
export function FlameRing({ progress, size = BOX, strokeWidth = 12, color, trackColor, children, accessibilityLabel, style }: FlameRingProps) {
  const { colors } = useTheme();
  const k = size / BOX;
  const p = clamp01(progress);
  const right = toPath(RIGHT, k);
  const left = toPath(LEFT, k);
  const stroke = color ?? colors.data.fat;
  const track = trackColor ?? colors.surfaceNested;
  const half = (d: string, len: number, key: string) =>
    p > 0 ? (
      <Path
        key={key}
        d={d}
        fill="none"
        stroke={stroke}
        strokeWidth={strokeWidth}
        strokeLinecap="round"
        strokeLinejoin="round"
        strokeDasharray={`${(len * k * p).toFixed(2)} ${(len * k + strokeWidth).toFixed(2)}`}
      />
    ) : null;

  return (
    <View
      style={[{ width: size, height: size }, style]}
      accessible
      accessibilityRole="progressbar"
      accessibilityLabel={accessibilityLabel}
      accessibilityValue={{ min: 0, max: 100, now: Math.round(p * 100) }}
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={Math.round(p * 100)}>
      <Svg width={size} height={size}>
        <Path d={right} fill="none" stroke={track} strokeWidth={strokeWidth} strokeLinecap="round" strokeLinejoin="round" />
        <Path d={left} fill="none" stroke={track} strokeWidth={strokeWidth} strokeLinecap="round" strokeLinejoin="round" />
        {half(right, RIGHT_LEN, 'r')}
        {half(left, LEFT_LEN, 'l')}
      </Svg>
      {children ? (
        <View
          pointerEvents="none"
          style={{ position: 'absolute', left: 0, right: 0, top: Math.round(66 * k), alignItems: 'center' }}>
          {children}
        </View>
      ) : null}
    </View>
  );
}
