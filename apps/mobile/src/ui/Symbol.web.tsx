/**
 * Web build of `SymbolIcon` – Metro picks this file for web, iOS keeps Symbol.tsx (SF Symbols).
 *
 * Apple's licence allows SF Symbols only on Apple platforms, so web draws the Material Symbols glyph
 * mapped in symbolMap.ts. Same props and semantics as iOS:
 * - `size`: the glyph is scaled so its longest side fills the `size` box (iOS "aspect fit");
 * - `weight`: SF weights map to the Material 400 / 600 fonts;
 * - `.fill` names use the Filled fonts; `color` takes the same semantic colors.
 * The fonts are subsets of the Material Symbols static fonts holding only the glyphs of symbolMap.ts
 * (assets/fonts/icons/, written by `npm run icons:subset`, 3–5 KB each). Each is fetched the first
 * time an icon needs it; until then the icon keeps its box empty, so layout does not shift.
 */
import { FontDisplay, loadAsync } from 'expo-font';
import type { SymbolWeight } from 'expo-symbols';
import { useEffect, useSyncExternalStore } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import type { SFSymbol, SymbolProps } from './Symbol';
import { webSymbolFor } from './symbolMap';
import { resolveColor, useTheme } from './useTheme';

export type { SFSymbol, SymbolProps };

/** `source`: a Metro asset module – on web, the font file's URL. */
type FontFace = { family: string; source: string | number };
type MaterialWeight = 400 | 600;

/**
 * One subset font per weight × fill – keep in sync with FACES in scripts/subset-icons.mjs (the test
 * checks that every file required here matches symbolMap.ts). Family names differ from the full
 * Material Symbols fonts so the two never shadow each other.
 */
/* eslint-disable @typescript-eslint/no-require-imports -- Metro asset modules; eslint-config-expo's allow-list lacks .woff2 */
const FACES: Record<MaterialWeight, { outline: FontFace; filled: FontFace }> = {
  400: {
    outline: { family: 'AuraIcons_400', source: require('../../assets/fonts/icons/material-symbols-400.woff2') },
    filled: {
      family: 'AuraIcons_400_Filled',
      source: require('../../assets/fonts/icons/material-symbols-400-filled.woff2'),
    },
  },
  600: {
    outline: { family: 'AuraIcons_600', source: require('../../assets/fonts/icons/material-symbols-600.woff2') },
    filled: {
      family: 'AuraIcons_600_Filled',
      source: require('../../assets/fonts/icons/material-symbols-600-filled.woff2'),
    },
  },
};
/* eslint-enable @typescript-eslint/no-require-imports */

/**
 * Neighbouring SF weights share a font file to keep downloads down. The app draws icons only at
 * regular, semibold and bold, so the light weights use 400 rather than shipping 300 fonts.
 */
const WEIGHT: Record<SymbolWeight, MaterialWeight> = {
  unspecified: 400,
  ultraLight: 400,
  thin: 400,
  light: 400,
  regular: 400,
  medium: 400,
  semibold: 600,
  bold: 600,
  heavy: 600,
  black: 600,
};

// --- Font loading: one request per face, shared by every icon; icons re-render when it lands. ---

const loadedFaces = new Set<string>();
const pendingFaces = new Set<string>();
const listeners = new Set<() => void>();

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

function loadFace(face: FontFace) {
  if (loadedFaces.has(face.family) || pendingFaces.has(face.family)) return;
  pendingFaces.add(face.family);
  loadAsync({ [face.family]: { uri: face.source, display: FontDisplay.BLOCK } })
    .then(() => {
      loadedFaces.add(face.family);
      listeners.forEach((listener) => listener());
    })
    .catch((error: unknown) => {
      // Offline first visit etc.: icons stay empty boxes; the next mount retries.
      if (__DEV__) console.warn(`[SymbolIcon] Could not load ${face.family}`, error);
    })
    .finally(() => pendingFaces.delete(face.family));
}

function useFontFace(face: FontFace | null): boolean {
  const ready = useSyncExternalStore(
    subscribe,
    () => face !== null && loadedFaces.has(face.family),
    () => false
  );
  useEffect(() => {
    if (face) loadFace(face);
  }, [face]);
  return ready;
}

const warnedNames = new Set<string>();

/** Material Symbols glyph for an SF Symbol name – decorative (hidden from screen readers). */
export function SymbolIcon({ name, size = 22, color = 'label', weight = 'regular', style, fallback }: SymbolProps) {
  const { colors } = useTheme();
  const glyph = webSymbolFor(name);
  const face = glyph ? FACES[WEIGHT[weight] ?? 400][glyph.fill ? 'filled' : 'outline'] : null;
  const ready = useFontFace(face);

  useEffect(() => {
    if (__DEV__ && !glyph && !warnedNames.has(name)) {
      warnedNames.add(name);
      console.warn(`[SymbolIcon] SF Symbol "${name}" has no web icon – add it to src/ui/symbolMap.ts.`);
    }
  }, [glyph, name]);

  const box = [{ width: size, height: size }, style];

  if (!glyph || !face) {
    if (fallback !== undefined) return <>{fallback}</>;
    // Dev: a visible dashed box so the gap gets noticed. Prod: an empty box of the same size.
    return <View aria-hidden style={[box, __DEV__ ? [styles.missing, { borderColor: colors.destructive }] : null]} />;
  }
  if (!ready) return <View aria-hidden style={box} />;

  const em = size * glyph.scale;
  const offset = (size - em) / 2;
  return (
    <View aria-hidden style={[box, styles.noPointer]}>
      <Text
        selectable={false}
        style={[
          styles.glyph,
          {
            fontFamily: face.family,
            fontSize: em,
            lineHeight: em,
            width: em,
            height: em,
            left: offset,
            top: offset,
            color: resolveColor(colors, color),
          },
        ]}>
        {String.fromCodePoint(glyph.codepoint)}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  noPointer: { pointerEvents: 'none' },
  // The font's em box (ascent 1.1 em, descent 0.1 em) exactly fills a line box of lineHeight = 1 em.
  glyph: { position: 'absolute', textAlign: 'center', fontWeight: '400', fontStyle: 'normal', userSelect: 'none' },
  missing: { borderWidth: 1, borderStyle: 'dashed', borderRadius: 4 },
});
