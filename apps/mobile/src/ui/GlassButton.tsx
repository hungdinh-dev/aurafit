import { BlurView } from 'expo-blur';
import { GlassView } from 'expo-glass-effect';
import { Platform, Pressable, StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';

import { hasLiquidGlass as HAS_LIQUID_GLASS, useFocusRing, useGlassMode, webGlassStyle } from './glass';
import { haptics } from './haptics';
import { LineIcon } from './icons/LineIcon';
import { SymbolIcon, type SFSymbol } from './Symbol';
import { Text } from './Text';
import { MIN_TOUCH, radii, spacing } from './theme';
import { useTheme } from './useTheme';

const IS_WEB = Platform.OS === 'web';
/** Bare icon ÷ button size: 24-pt icon in the 44-pt button (20 in a 36-pt sheet header). */
const BARE_ICON_RATIO = 24 / 44;

export type GlassSurfaceProps = {
  /** Tint the glass (e.g. brand mint for the capture button). */
  tintColor?: string;
  interactive?: boolean;
  style?: StyleProp<ViewStyle>;
  children?: React.ReactNode;
};

/**
 * Control-layer glass surface: Liquid Glass on iOS 26+, expo-blur material on older iOS,
 * CSS backdrop blur on web, translucent fill on Android. With Reduce Transparency / Increase
 * Contrast (the in-app switches or the OS settings) every platform draws the opaque, edged
 * `--glass-solid` surface instead. Use ONLY for floating controls / toolbars – never for content cards.
 */
export const GlassSurface: (props: GlassSurfaceProps) => React.JSX.Element = IS_WEB
  ? WebGlassSurface
  : NativeGlassSurface;

/** Web: `--glass-bg` + `backdrop-filter` (design-language §3.1). */
function WebGlassSurface({ tintColor, style, children }: GlassSurfaceProps) {
  const { colors, isDark } = useTheme();
  const mode = useGlassMode();
  return <View style={[style, webGlassStyle(colors, isDark, mode, tintColor)]}>{children}</View>;
}

function NativeGlassSurface({ tintColor, interactive = false, style, children }: GlassSurfaceProps) {
  const { colors, isDark } = useTheme();
  const mode = useGlassMode();
  if (mode !== 'glass') {
    // Liquid Glass and UIBlurEffect only follow the iOS setting; the in-app switch needs a plain
    // view. The solid/contrast styles are plain RN styles (boxShadow is native since RN 0.76).
    return <View style={[style, webGlassStyle(colors, isDark, mode, tintColor)]}>{children}</View>;
  }
  if (HAS_LIQUID_GLASS) {
    return (
      <GlassView glassEffectStyle="regular" tintColor={tintColor} isInteractive={interactive} style={style}>
        {children}
      </GlassView>
    );
  }
  const border = { borderWidth: StyleSheet.hairlineWidth, borderColor: colors.glassBorder };
  if (Platform.OS === 'ios' && !tintColor) {
    return (
      <BlurView
        tint={isDark ? 'systemChromeMaterialDark' : 'systemChromeMaterialLight'}
        intensity={80}
        style={[style, border, styles.clip]}>
        {children}
      </BlurView>
    );
  }
  return (
    <View style={[style, border, styles.clip, { backgroundColor: tintColor ?? colors.glassFallback }]}>
      {children}
    </View>
  );
}

export type GlassButtonProps = {
  /** Required: VoiceOver label (already translated). */
  accessibilityLabel: string;
  onPress?: () => void;
  symbol?: SFSymbol;
  /** Optional short text (renders a pill instead of a circle). */
  label?: string;
  /** Brand-tinted glass for the ONE prominent floating action (e.g. capture). */
  prominent?: boolean;
  /** Diameter / height in pt (default 44, HIG minimum). */
  size?: number;
  /** Symbol/text color override. */
  color?: string;
  /**
   * Icon-only buttons are bare (UI-01 FR-4: just the line icon, no glass). Set this when the button
   * sits on a photo or another non-uniform background: it keeps the glass so the icon stays
   * ≥ 3:1 (BR-1). Buttons with a `label` and `prominent` ones always keep their surface.
   */
  overMedia?: boolean;
  accessibilityHint?: string;
  /** Icon-only button that opens a popover: whether it is open (announced, and drawn pressed). */
  expanded?: boolean;
  style?: StyleProp<ViewStyle>;
  testID?: string;
};

/**
 * Round (or pill) floating button – header actions (streak, settings), back / close and the
 * capture FAB. Icon-only and not `prominent`: a bare 24-pt line icon with a 44-pt hit area
 * (`overMedia` brings the glass back). With a `label` or `prominent`: the glass pill / circle.
 */
export function GlassButton({
  accessibilityLabel,
  onPress,
  symbol,
  label,
  prominent = false,
  size = MIN_TOUCH,
  color,
  overMedia = false,
  accessibilityHint,
  expanded,
  style,
  testID,
}: GlassButtonProps) {
  const { colors } = useTheme();
  const glass = useGlassMode() === 'glass';
  const bare = !label && !prominent && !overMedia;
  // Interactive Liquid Glass gives its own press feedback; every other surface dims instead.
  const liquid = HAS_LIQUID_GLASS && glass;
  const ring = useFocusRing(colors.tint);
  const fg = color ?? (prominent ? colors.onTint : colors.label);
  const radius = label ? radii.pill : size / 2;
  const shape: ViewStyle = label
    ? { height: size, borderRadius: radius, paddingHorizontal: spacing.md }
    : { width: size, height: size, borderRadius: radius };

  if (bare) {
    return (
      <Pressable
        testID={testID}
        accessibilityRole="button"
        accessibilityLabel={accessibilityLabel}
        accessibilityHint={accessibilityHint}
        aria-expanded={expanded}
        onPress={() => {
          haptics.light();
          onPress?.();
        }}
        onFocus={ring.onFocus}
        onBlur={ring.onBlur}
        style={({ pressed }) => [
          shape,
          styles.center,
          { opacity: pressed ? 0.5 : 1 },
          expanded ? { backgroundColor: colors.fill } : null,
          ring.style ? [ring.style, { borderRadius: radius }] : null,
          style,
        ]}>
        {symbol ? <LineIcon name={symbol} size={Math.round(size * BARE_ICON_RATIO)} color={fg} /> : null}
      </Pressable>
    );
  }

  return (
    <Pressable
      testID={testID}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      accessibilityHint={accessibilityHint}
      onPress={() => {
        haptics.light();
        onPress?.();
      }}
      onFocus={ring.onFocus}
      onBlur={ring.onBlur}
      style={({ pressed }) => [
        { opacity: pressed && !liquid ? 0.75 : 1 },
        ring.style ? [ring.style, { borderRadius: radius }] : null,
        style,
      ]}>
      <GlassSurface
        tintColor={prominent ? colors.tint : undefined}
        interactive
        // Web and the solid/contrast styles carry their own glow (boxShadow); the RN shadow props
        // are only for native glass.
        style={[shape, styles.center, prominent && glass && !IS_WEB ? [styles.prominentShadow, { shadowColor: colors.tint }] : null]}>
        <View style={styles.content}>
          {symbol ? <SymbolIcon name={symbol} size={Math.round(size * 0.42)} color={fg} weight="semibold" /> : null}
          {label ? (
            <Text variant="subheadline" weight="600" color={fg}>
              {label}
            </Text>
          ) : null}
        </View>
      </GlassSurface>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  clip: { overflow: 'hidden' },
  center: { alignItems: 'center', justifyContent: 'center' },
  content: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  prominentShadow: {
    shadowOpacity: 0.28,
    shadowRadius: 13,
    shadowOffset: { width: 0, height: 10 },
  },
});
