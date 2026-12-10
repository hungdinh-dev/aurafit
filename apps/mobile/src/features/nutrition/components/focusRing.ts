import { useState } from 'react';
import { Platform, type NativeSyntheticEvent, type ViewStyle } from 'react-native';

type FocusHandlers = {
  onFocus?: (event: NativeSyntheticEvent<unknown>) => void;
  onBlur?: () => void;
  style: ViewStyle | null;
};

const NONE: FocusHandlers = { style: null };

/** Keyboard focus only (`:focus-visible`), not after a click; true where it cannot be checked. */
export function isFocusVisible(event: unknown): boolean {
  const target = (event as { currentTarget?: unknown } | null)?.currentTarget as
    { matches?: (s: string) => boolean } | undefined;
  if (typeof target?.matches !== 'function') return true;
  try {
    return target.matches(':focus-visible');
  } catch {
    return true;
  }
}

/**
 * Web: a 2-px tint outline while a custom Pressable has keyboard focus (same look as
 * `RowActionButton` and the web dialogs). Native: no-op.
 */
export function useFocusRing(color: string, offset = -2): FocusHandlers {
  const [visible, setVisible] = useState(false);
  if (Platform.OS !== 'web') return NONE;
  return {
    onFocus: (event) => setVisible(isFocusVisible(event)),
    onBlur: () => setVisible(false),
    style: visible ? { outlineStyle: 'solid', outlineWidth: 2, outlineOffset: offset, outlineColor: color } : null,
  };
}
