import { useState } from 'react';
import { Pressable, StyleSheet } from 'react-native';

import { MIN_TOUCH, SymbolIcon, haptics, useTheme, type SFSymbol } from '@/ui';

export type RowActionButtonProps = {
  symbol: SFSymbol;
  /** Already translated, names the row: "Xoá Cà phê sữa đá". */
  accessibilityLabel: string;
  onPress: () => void;
  /** Icon turns red on hover / keyboard focus (delete). */
  destructive?: boolean;
  disabled?: boolean;
  /** Icon color (default secondary label), e.g. the tint for an "add" button. */
  color?: string;
  /** Icon size (default 18). */
  size?: number;
};

/**
 * 44-pt icon button at the end of a list row. The web build shows it for actions that iOS keeps
 * behind long-press (delete a meal, remove a task): a mouse or keyboard user cannot discover those.
 * Hover background and a keyboard-only focus ring, like the web dialog buttons.
 */
export function RowActionButton({
  symbol,
  accessibilityLabel,
  onPress,
  destructive,
  disabled,
  color,
  size = 18,
}: RowActionButtonProps) {
  const { colors } = useTheme();
  const [hovered, setHovered] = useState(false);
  const [focusVisible, setFocusVisible] = useState(false);
  const active = hovered || focusVisible;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      accessibilityState={{ disabled: !!disabled }}
      disabled={disabled}
      onPress={() => {
        haptics.selection();
        onPress();
      }}
      onHoverIn={() => setHovered(true)}
      onHoverOut={() => setHovered(false)}
      onFocus={(e) => setFocusVisible(isFocusVisible(e))}
      onBlur={() => setFocusVisible(false)}
      style={({ pressed }) => [
        styles.hit,
        {
          backgroundColor: pressed ? colors.surfaceNested : hovered ? colors.fill : 'transparent',
          opacity: disabled ? 0.4 : 1,
        },
        focusVisible ? { outlineStyle: 'solid', outlineWidth: 2, outlineOffset: -2, outlineColor: colors.tint } : null,
      ]}>
      <SymbolIcon
        name={symbol}
        size={size}
        color={destructive && active ? colors.destructive : (color ?? colors.secondaryLabel)}
      />
    </Pressable>
  );
}

/** Keyboard focus only (`:focus-visible`), not after a click; true where it cannot be checked. */
function isFocusVisible(event: unknown): boolean {
  const target = (event as { currentTarget?: unknown } | null)?.currentTarget as
    { matches?: (s: string) => boolean } | undefined;
  if (typeof target?.matches !== 'function') return true;
  try {
    return target.matches(':focus-visible');
  } catch {
    return true;
  }
}

const styles = StyleSheet.create({
  hit: {
    width: MIN_TOUCH,
    height: MIN_TOUCH,
    borderRadius: MIN_TOUCH / 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
