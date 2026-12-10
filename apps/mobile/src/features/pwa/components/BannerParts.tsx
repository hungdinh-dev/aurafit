import { Pressable, StyleSheet, View } from 'react-native';

import { MIN_TOUCH, SymbolIcon, Text, spacing, useTheme, type SFSymbol } from '@/ui';
import { useFocusRing } from '@/ui/glass';

/**
 * Screen-reader announcement (web `role="status"` + `aria-live="polite"`), visually hidden. Keep it
 * mounted and change `text`: live regions only announce changes of an element that already exists.
 */
export function LiveRegion({ text }: { text: string }) {
  return (
    <View role="status" aria-live="polite" style={styles.visuallyHidden}>
      <Text variant="footnote">{text}</Text>
    </View>
  );
}

/** 44-pt round icon button for banners (close, collapse). */
export function IconButton({
  symbol,
  label,
  onPress,
  onFocus,
  secondary = false,
}: {
  symbol: SFSymbol;
  label: string;
  onPress: () => void;
  onFocus?: () => void;
  /** Quieter glyph (secondary label colour) for cards on the content layer. */
  secondary?: boolean;
}) {
  const { colors } = useTheme();
  const ring = useFocusRing(colors.tint);
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={onPress}
      onFocus={(e) => {
        ring.onFocus?.(e);
        onFocus?.();
      }}
      onBlur={ring.onBlur}
      style={({ pressed }) => [styles.iconButton, { opacity: pressed ? 0.6 : 1 }, ring.style]}>
      <SymbolIcon
        name={symbol}
        size={secondary ? 13 : 15}
        color={secondary ? colors.secondaryLabel : colors.label}
        weight="semibold"
      />
    </Pressable>
  );
}

/** Text-only disclosure / link button inside a banner (≥ 44 pt tall). */
export function TextButton({
  title,
  onPress,
  symbol,
  expanded,
  onFocus,
}: {
  title: string;
  onPress: () => void;
  symbol?: SFSymbol;
  /** Disclosure state (`aria-expanded`). */
  expanded?: boolean;
  onFocus?: () => void;
}) {
  const { colors } = useTheme();
  const ring = useFocusRing(colors.tint);
  return (
    <Pressable
      accessibilityRole="button"
      aria-expanded={expanded}
      onPress={onPress}
      onFocus={(e) => {
        ring.onFocus?.(e);
        onFocus?.();
      }}
      onBlur={ring.onBlur}
      style={({ pressed }) => [styles.textButton, { opacity: pressed ? 0.6 : 1 }, ring.style]}>
      <Text variant="footnote" weight="600" color={colors.label}>
        {title}
      </Text>
      {symbol ? <SymbolIcon name={symbol} size={12} color={colors.label} weight="semibold" /> : null}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  // Classic "sr-only": 1 px, clipped – still in the accessibility tree (opacity 0 / display none
  // would risk the announcement being dropped).
  visuallyHidden: {
    position: 'absolute',
    width: 1,
    height: 1,
    margin: -1,
    padding: 0,
    overflow: 'hidden',
    pointerEvents: 'none',
  },
  iconButton: {
    width: MIN_TOUCH,
    height: MIN_TOUCH,
    borderRadius: MIN_TOUCH / 2,
    alignItems: 'center',
    justifyContent: 'center',
    marginVertical: -spacing.sm,
    marginRight: -spacing.sm,
  },
  textButton: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
    minHeight: MIN_TOUCH,
    alignSelf: 'flex-start',
    borderRadius: spacing.sm,
    marginVertical: -spacing.sm,
  },
});
