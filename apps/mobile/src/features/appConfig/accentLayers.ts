import { create } from 'zustand';

import { kv } from '@/lib/storage';
import { setAccentOverride } from '@/ui/accent';

import {
  accentSourceOf,
  accentTokens,
  isDefaultTheme,
  parseAccentChoice,
  type AccentChoice,
  type AccentSource,
  type ThemeConfig,
} from './theme';

/**
 * Which accent this device paints: the signed-in account's own colour, else the published default,
 * else the built-in mint (UI-05). The account's colour is kept in `kv` with its user id, so the
 * next start paints it at once; signing out drops it, so the sign-in screen and the next account
 * never show it.
 *
 * Web: the inline script of public/index.html reads `dark.tint` / `light.tint` of this cache for the
 * boot screen. Keep the key and those fields in sync with it.
 */
export const ACCENT_CACHE_KEY = 'aurafit.accent.v1';

type Layers = {
  /** Default painted since the app started. */
  published: ThemeConfig | null;
  /** The account's own colour; null = follow the default. */
  choice: AccentChoice;
};

export const useAccentLayers = create<Layers>(() => ({ published: null, choice: null }));

function paint({ published, choice }: Layers) {
  const source: AccentSource | null = accentSourceOf(choice) ?? published;
  setAccentOverride(
    source && !isDefaultTheme(source) ? { dark: accentTokens(source, 'dark'), light: accentTokens(source, 'light') } : null,
  );
}
useAccentLayers.subscribe(paint);

export function setPublishedAccent(published: ThemeConfig | null): void {
  useAccentLayers.setState({ published });
}

type Cached = { userId: string; choice: AccentChoice };

function readCache(): Cached | null {
  try {
    const raw = JSON.parse(kv.getString(ACCENT_CACHE_KEY) ?? 'null') as { userId?: unknown; choice?: unknown } | null;
    return raw && typeof raw.userId === 'string' ? { userId: raw.userId, choice: parseAccentChoice(raw.choice) } : null;
  } catch {
    return null;
  }
}

/** Startup, before the session is read: the colour of the account that last used this device. */
export function paintCachedAccent(): void {
  useAccentLayers.setState({ choice: readCache()?.choice ?? null });
}

/**
 * Follow an account. `stored` = its `profiles.accent`, or undefined while the profile has not
 * arrived (offline start): then this account's cached colour, never another account's.
 */
export function followAccount(userId: string | null, stored: unknown): void {
  if (!userId) {
    kv.remove(ACCENT_CACHE_KEY);
    useAccentLayers.setState({ choice: null });
    return;
  }
  if (stored === undefined) {
    const cached = readCache();
    useAccentLayers.setState({ choice: cached?.userId === userId ? cached.choice : null });
    return;
  }
  const choice = parseAccentChoice(stored);
  const source = accentSourceOf(choice);
  if (source) kv.setString(ACCENT_CACHE_KEY, JSON.stringify({ userId, choice, ...source }));
  else kv.remove(ACCENT_CACHE_KEY);
  useAccentLayers.setState({ choice });
}
