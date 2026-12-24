import { isLiquidGlassAvailable } from 'expo-glass-effect';
import { useState } from 'react';
import { Platform, type ViewStyle } from 'react-native';

import type { ThemeColors } from './theme';
import { useTheme } from './useTheme';

function detect() {
  if (Platform.OS !== 'ios') return false;
  try {
    return isLiquidGlassAvailable();
  } catch {
    return false;
  }
}

/** true on iOS 26+ builds where Liquid Glass (UIGlassEffect) is available. Evaluated once. */
export const hasLiquidGlass = detect();

// ---------------------------------------------------------------------------------------------
// Web glass (design-language §3, §3.1): CSS backdrop blur over `--glass-bg`, solid when the user
// asks for less transparency or more contrast. `webGlassStyle` solid/contrast styles are plain RN
// styles, so native code may use them too (in-app Reduce Transparency on iOS).
// ---------------------------------------------------------------------------------------------

/** `glass` = blurred translucency · `solid` = Reduce Transparency · `contrast` = Increase Contrast. */
export type WebGlassMode = 'glass' | 'solid' | 'contrast';

export function glassModeFor(increaseContrast: boolean, reduceTransparency: boolean): WebGlassMode {
  if (increaseContrast) return 'contrast';
  if (reduceTransparency) return 'solid';
  return 'glass';
}

/**
 * Glass mode from the effective Appearance flags: the in-app switches (Settings → Appearance)
 * OR the OS settings (`prefers-contrast: more`, `prefers-reduced-transparency: reduce` on web;
 * Increase Contrast / Reduce Transparency on iOS). Safari has no reduced-transparency query yet,
 * hence the in-app switch (design-language §3.1.3).
 */
export function useGlassMode(): WebGlassMode {
  const { increaseContrast, reduceTransparency } = useTheme();
  return glassModeFor(increaseContrast, reduceTransparency);
}

/** Web name of `useGlassMode` (kept for existing callers). */
export const useWebGlassMode = useGlassMode;

const GLASS_BLUR = 'blur(28px) saturate(180%)';
const GLASS_SHADOW = {
  dark: 'inset 0 1px 0 rgba(255,255,255,0.16), 0 10px 30px rgba(0,0,0,0.5)',
  light: 'inset 0 1px 0 rgba(255,255,255,0.9), 0 8px 24px rgba(0,0,0,0.10)',
} as const;
/** Brand-tinted glass (`.glass-accent` in the mockups) – the capture button. */
/** Glow in the button's own colour, 28 % (`47` = alpha of a `#RRGGBB` tint). */
const tintedShadow = (tint: string) =>
  `inset 0 1px 0 rgba(255,255,255,0.5), 0 10px 26px ${/^#[0-9A-Fa-f]{6}$/.test(tint) ? `${tint}47` : 'rgba(0,0,0,0.2)'}`;
const TINTED_BORDER = 'rgba(255,255,255,0.45)';

/**
 * Style for a floating glass control on web. React Native Web passes `backdropFilter` through
 * (and adds `-webkit-backdrop-filter` for Safari); it is not part of the RN style types.
 */
export function webGlassStyle(
  colors: ThemeColors,
  isDark: boolean,
  mode: WebGlassMode,
  tintColor?: string
): ViewStyle {
  if (tintColor) {
    // Opaque tint: nothing to blur. Increase Contrast swaps the soft glow for a solid edge.
    return mode === 'contrast'
      ? { backgroundColor: tintColor, borderWidth: 1, borderColor: colors.label }
      : { backgroundColor: tintColor, borderWidth: 0.5, borderColor: TINTED_BORDER, boxShadow: tintedShadow(tintColor) };
  }
  if (mode === 'contrast') {
    return { backgroundColor: colors.glassSolid, borderWidth: 1, borderColor: colors.tertiaryLabel };
  }
  const shadow = isDark ? GLASS_SHADOW.dark : GLASS_SHADOW.light;
  if (mode === 'solid') {
    return { backgroundColor: colors.glassSolid, borderWidth: 0.5, borderColor: colors.glassBorder, boxShadow: shadow };
  }
  const blur = { backdropFilter: GLASS_BLUR } as ViewStyle;
  return { ...blur, backgroundColor: colors.glassFallback, borderWidth: 0.5, borderColor: colors.glassBorder, boxShadow: shadow };
}

// ---------------------------------------------------------------------------------------------
// Keyboard focus ring for web controls (`:focus-visible` – not shown for mouse/touch focus).
// ---------------------------------------------------------------------------------------------

function isFocusVisible(event: unknown): boolean {
  const target = (event as { target?: unknown } | null)?.target;
  if (typeof Element === 'undefined' || !(target instanceof Element)) return false;
  try {
    return target.matches(':focus-visible');
  } catch {
    return true; // very old browsers: no :focus-visible – always show the ring
  }
}

export type FocusRing = {
  onFocus?: (event: unknown) => void;
  onBlur?: () => void;
  /** Outline style to merge into the control's style (none on native). */
  style: ViewStyle | null;
};

const NO_RING: FocusRing = { style: null };

/**
 * 2-pt accent outline while a control has keyboard focus (web). Native: no-op.
 * Spread `onFocus`/`onBlur` on the Pressable and add `style` to its style.
 */
export function useFocusRing(color: string, offset = 2): FocusRing {
  const [visible, setVisible] = useState(false);
  if (Platform.OS !== 'web') return NO_RING;
  return {
    onFocus: (event) => setVisible(isFocusVisible(event)),
    onBlur: () => setVisible(false),
    style: visible
      ? { outlineColor: color, outlineStyle: 'solid', outlineWidth: 2, outlineOffset: offset }
      : { outlineWidth: 0 },
  };
}
