import { Platform } from 'react-native';
import Svg, { Circle, G, Path, Rect } from 'react-native-svg';

/**
 * Hide a decorative SVG from assistive tech. react-native-svg forwards props to the DOM on web,
 * where the native-only accessibility props trigger React warnings – use aria-hidden there.
 */
export const decorativeSvgProps =
  Platform.OS === 'web'
    ? ({ 'aria-hidden': true } as const)
    : ({ accessibilityElementsHidden: true, importantForAccessibility: 'no' } as const);

/**
 * Line icons of the sign-in mockups (LoginOtp.dc.html), drawn with react-native-svg so they look the
 * same on iOS and web (SF Symbols are iOS-only).
 */
export type AuthIconName = 'chevronLeft' | 'alert' | 'clock' | 'mail' | 'phonePlus' | 'info' | 'check';

const shapes: Record<AuthIconName, React.ReactNode> = {
  chevronLeft: <Path d="M15 5l-7 7 7 7" />,
  alert: (
    <>
      <Circle cx={12} cy={12} r={9} />
      <Path d="M12 7.5v5.5M12 16.4v.1" />
    </>
  ),
  clock: (
    <>
      <Circle cx={12} cy={12} r={9} />
      <Path d="M12 7v5l3 2" />
    </>
  ),
  mail: (
    <>
      <Rect x={3} y={5} width={18} height={14} rx={2.5} />
      <Path d="M3.5 7l8.5 6 8.5-6" />
    </>
  ),
  phonePlus: (
    <>
      <Rect x={6.5} y={2.5} width={11} height={19} rx={2.5} />
      <Path d="M12 9v6M9 12h6" />
    </>
  ),
  info: (
    <>
      <Circle cx={12} cy={12} r={9} />
      <Path d="M12 11v5M12 7.6v.1" />
    </>
  ),
  check: <Path d="M5 12l5 5 9-10" />,
};

export function AuthIcon({
  name,
  color,
  size = 20,
  strokeWidth = 2,
}: {
  name: AuthIconName;
  color: string;
  size?: number;
  strokeWidth?: number;
}) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" {...decorativeSvgProps}>
      <G fill="none" stroke={color} strokeWidth={strokeWidth} strokeLinecap="round" strokeLinejoin="round">
        {shapes[name]}
      </G>
    </Svg>
  );
}
