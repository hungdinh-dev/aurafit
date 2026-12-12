import { Platform, StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import Svg, { Path } from 'react-native-svg';

import { SymbolIcon, type SFSymbol } from '../Symbol';
import { resolveColor, useTheme, type SemanticColor } from '../useTheme';
import { FILLED_GLYPHS, LINE_GLYPHS, type LineGlyph } from './glyphs';

/** Stroke of the line set on its 24-pt grid (UI-01 FR-2). */
export const LINE_ICON_STROKE = 1.8;

export type LineIconVariant = 'outline' | 'filled';

export type LineIconProps = {
  /** SF Symbol name; `.fill` names draw the outline too (see icons/glyphs.ts). */
  name: SFSymbol;
  /** Box size in pt (default 24 – lists; tabs use 26). The glyph keeps the 24-grid padding. */
  size?: number;
  color?: SemanticColor | (string & {});
  /** `filled` = the solid glyph of a selected tab, where one exists; otherwise the outline. */
  variant?: LineIconVariant;
  strokeWidth?: number;
  style?: StyleProp<ViewStyle>;
};

/**
 * react-native-svg forwards props to the DOM on web, where the native-only accessibility props
 * trigger React warnings – use aria-hidden there.
 */
const decorativeSvgProps =
  Platform.OS === 'web'
    ? ({ 'aria-hidden': true } as const)
    : ({ accessibilityElementsHidden: true, importantForAccessibility: 'no' } as const);

const outlines: Partial<Record<string, LineGlyph>> = LINE_GLYPHS;
const solids: Partial<Record<string, LineGlyph>> = FILLED_GLYPHS;
const own = (map: Partial<Record<string, LineGlyph>>, name: string) =>
  Object.prototype.hasOwnProperty.call(map, name) ? map[name] : undefined;

/** Glyph drawn for `name`, or `undefined` when the line set has none (LineIcon then uses SymbolIcon). */
export function lineGlyphFor(name: SFSymbol, variant: LineIconVariant = 'outline'): LineGlyph | undefined {
  return (variant === 'filled' ? own(solids, name) : undefined) ?? own(outlines, name);
}

export function hasLineIcon(name: SFSymbol): boolean {
  return lineGlyphFor(name) !== undefined;
}

/**
 * Outline icon of the UI-01 line set (24 grid, stroke 1.8, round caps) – identical on iOS, Android
 * and web, decorative (hidden from screen readers). Use for list rows, score rows, options, tabs and
 * bare header buttons; no tile behind it. Names outside the set fall back to `SymbolIcon`.
 */
export function LineIcon({
  name,
  size = 24,
  color = 'label',
  variant = 'outline',
  strokeWidth = LINE_ICON_STROKE,
  style,
}: LineIconProps) {
  const { colors } = useTheme();
  const tint = resolveColor(colors, color);
  const glyph = lineGlyphFor(name, variant);

  if (!glyph) {
    // SF Symbols / Material glyphs fill their box; the line set keeps ~3 pt of padding on 24.
    return (
      <View style={[{ width: size, height: size }, styles.center, style]}>
        <SymbolIcon name={name} size={Math.round(size * 0.8)} color={tint} />
      </View>
    );
  }
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" style={style} {...decorativeSvgProps}>
      {glyph.solid ? <Path d={glyph.solid} fill={tint} /> : null}
      {glyph.d ? (
        <Path
          d={glyph.d}
          fill="none"
          stroke={tint}
          strokeWidth={strokeWidth}
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      ) : null}
    </Svg>
  );
}

const styles = StyleSheet.create({ center: { alignItems: 'center', justifyContent: 'center' } });
