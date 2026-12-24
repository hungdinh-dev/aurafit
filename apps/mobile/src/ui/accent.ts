import type { ColorSchemeName, ThemeColors } from './theme';

/**
 * Brand accent other than the built-in mint: the account's own colour or the default published by
 * an admin (`features/appConfig/accentLayers.ts`). The UI kit only
 * holds the value; `useTheme()` lays it over the built-in tokens. `null` = built-in mint.
 */
export type AccentOverride = Record<ColorSchemeName, Pick<ThemeColors, 'tint' | 'onTint' | 'tintText' | 'tintSoft'>>;

let current: AccentOverride | null = null;
let version = 0;
const listeners = new Set<() => void>();

export function getAccentOverride(): { value: AccentOverride | null; version: number } {
  return { value: current, version };
}

export function setAccentOverride(next: AccentOverride | null): void {
  if (JSON.stringify(next) === JSON.stringify(current)) return;
  current = next;
  version += 1;
  listeners.forEach((l) => l());
}

export function subscribeAccentOverride(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}
