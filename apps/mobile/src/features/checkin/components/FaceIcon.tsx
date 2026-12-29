import { Platform } from 'react-native';
import Svg, { Path } from 'react-native-svg';

import { resolveColor, useTheme, type SemanticColor } from '@/ui';

const HEAD = 'M12 3a9 9 0 1 0 0 18a9 9 0 1 0 0-18zM9 9.5h.01M15 9.5h.01';
/** Mouth per feeling, 1 = very tired … 5 = great (board CI1a). */
const MOUTH: Readonly<Record<number, string>> = {
  1: 'M8.3 16.7c1-2 2.2-2.7 3.7-2.7s2.7.7 3.7 2.7',
  2: 'M9 15.9c.9-.7 1.9-1 3-1s2.1.3 3 1',
  3: 'M9 15h6',
  4: 'M9 14.2c.9.9 1.9 1.3 3 1.3s2.1-.4 3-1.3',
  5: 'M8 13.3c.7 2.3 2.2 3.4 4 3.4s3.3-1.1 4-3.4z',
};

// react-native-svg forwards props to the DOM on web: hide with aria-hidden there (as LineIcon does).
const decorative =
  Platform.OS === 'web'
    ? ({ 'aria-hidden': true } as const)
    : ({ accessibilityElementsHidden: true, importantForAccessibility: 'no' } as const);

/** Line face of a feeling from 1 to 5, hidden from screen readers: its name stands next to it. */
export function FaceIcon({ value, size, color = 'label', strokeWidth = 1.7 }: {
  value: number;
  size: number;
  color?: SemanticColor;
  strokeWidth?: number;
}) {
  const { colors } = useTheme();
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" {...decorative}>
      <Path
        d={HEAD + (MOUTH[value] ?? MOUTH[3])}
        fill="none"
        stroke={resolveColor(colors, color)}
        strokeWidth={strokeWidth}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </Svg>
  );
}
