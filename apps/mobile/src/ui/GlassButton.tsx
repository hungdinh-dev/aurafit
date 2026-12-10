import { BlurView } from 'expo-blur';
import { GlassView } from 'expo-glass-effect';
import { Platform, Pressable, StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';

import { hasLiquidGlass as HAS_LIQUID_GLASS, useFocusRing, useGlassMode, webGlassStyle } from './glass';
import { haptics } from './haptics';
import { SymbolIcon, type SFSymbol } from './Symbol';
import { Text } from './Text';
import { MIN_TOUCH, radii, spacing } from './theme';
import { useTheme } from './useTheme';

const IS_WEB = Platform.OS === 'web';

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
  accessibilityHint?: string;
  style?: StyleProp<ViewStyle>;
  testID?: string;
};

/** Round (or pill) floating glass button – header actions (streak, settings) and the capture FAB. */
export function GlassButton({
  accessibilityLabel,
  onPress,
  symbol,
  label,
  prominent = false,
  size = MIN_TOUCH,
  color,
  accessibilityHint,
  style,
  testID,
}: GlassButtonProps) {
  const { colors } = useTheme();
  const glass = useGlassMode() === 'glass';
  // Interactive Liquid Glass gives its own press feedback; every other surface dims instead.
  const liquid = HAS_LIQUID_GLASS && glass;
  const ring = useFocusRing(colors.tint);
  const fg = color ?? (prominent ? colors.onTint : colors.label);
  const radius = label ? radii.pill : size / 2;
  const shape: ViewStyle = label
    ? { height: size, borderRadius: radius, paddingHorizontal: spacing.md }
    : { width: size, height: size, borderRadius: radius };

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
        style={[shape, styles.center, prominent && glass && !IS_WEB ? styles.prominentShadow : null]}>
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
    shadowColor: '#4BE3A7',
    shadowOpacity: 0.28,
    shadowRadius: 13,
    shadowOffset: { width: 0, height: 10 },
  },
});
