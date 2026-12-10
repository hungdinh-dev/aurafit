import { AccessibilityInfo, Platform } from 'react-native';

/** OS display settings that combine with the in-app Appearance switches (effective = user OR OS). */
export type SystemAccessibility = {
  reduceTransparency: boolean;
  increaseContrast: boolean;
  /**
   * OS text size as a multiple of the 17-pt body that the app must apply itself. Native: 1 –
   * React Native applies Dynamic Type / font scale on its own (`allowFontScaling`).
   */
  textScale: number;
};

let state: SystemAccessibility = { reduceTransparency: false, increaseContrast: false, textScale: 1 };
const listeners = new Set<() => void>();
let started = false;

function update(patch: Partial<SystemAccessibility>) {
  const next = { ...state, ...patch };
  if (next.reduceTransparency === state.reduceTransparency && next.increaseContrast === state.increaseContrast) return;
  state = next;
  listeners.forEach((l) => l());
}

function track(read: () => Promise<boolean>, event: string, key: 'reduceTransparency' | 'increaseContrast') {
  try {
    read()
      .then((v) => update({ [key]: !!v }))
      .catch(() => {});
    // The event names are a closed union in RN's types; `event` is one of them.
    AccessibilityInfo.addEventListener(event as 'reduceTransparencyChanged', (v: boolean) => update({ [key]: !!v }));
  } catch {
    // AccessibilityInfo unavailable (tests)
  }
}

function start() {
  if (started) return;
  started = true;
  if (Platform.OS === 'ios') {
    track(() => AccessibilityInfo.isReduceTransparencyEnabled(), 'reduceTransparencyChanged', 'reduceTransparency');
    // iOS "Increase Contrast" = UIAccessibilityDarkerSystemColorsEnabled
    track(() => AccessibilityInfo.isDarkerSystemColorsEnabled(), 'darkerSystemColorsChanged', 'increaseContrast');
  } else if (Platform.OS === 'android') {
    track(() => AccessibilityInfo.isHighTextContrastEnabled(), 'highTextContrastChanged', 'increaseContrast');
  }
}

/** Current OS flags (false until the first async read resolves). Stable object between changes. */
export function getSystemAccessibility(): SystemAccessibility {
  start();
  return state;
}

export function subscribeSystemAccessibility(listener: () => void): () => void {
  start();
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}
