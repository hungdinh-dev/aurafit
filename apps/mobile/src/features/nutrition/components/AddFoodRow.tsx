import { useState } from 'react';
import { Platform, Pressable, StyleSheet, View } from 'react-native';

import { MIN_TOUCH, SymbolIcon, Text, haptics, spacing, useTheme } from '@/ui';

import { useFocusRing } from './focusRing';

export type AddFoodRowProps = {
  title: string;
  /** Leading picture (`FoodThumb`). */
  thumb?: React.ReactNode;
  /** "1 tô (≈ 550 g) · 450 kcal · P 28 g". */
  meta: string;
  /** Servings of this food already in the tray (0 = none) and how to print them ("1½"). */
  count: number;
  countText: string;
  /** Opens the portion editor. */
  onOpen: () => void;
  openLabel: string;
  /** Adds one serving to the tray. */
  onAdd: () => void;
  addLabel: string;
  disabled?: boolean;
};

/**
 * A food in the "Thêm món" sheet (search result / recent / category): tapping the row opens the
 * portion editor, the trailing "+" adds one serving at once and then shows how many servings are
 * in the tray (MyFitnessPal / Lose It! quick add). Both targets are ≥ 44 pt.
 */
export function AddFoodRow({
  title,
  thumb,
  meta,
  count,
  countText,
  onOpen,
  openLabel,
  onAdd,
  addLabel,
  disabled,
}: AddFoodRowProps) {
  const { colors } = useTheme();
  const [hovered, setHovered] = useState(false);
  const ring = useFocusRing(colors.tint);
  const addRing = useFocusRing(colors.tint);
  const inTray = count > 0;

  return (
    <View style={styles.row}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={openLabel}
        accessibilityState={{ disabled: !!disabled }}
        disabled={disabled}
        onPress={onOpen}
        onHoverIn={() => setHovered(true)}
        onHoverOut={() => setHovered(false)}
        onFocus={ring.onFocus}
        onBlur={ring.onBlur}
        style={({ pressed }) => [
          styles.main,
          {
            backgroundColor: pressed
              ? colors.surfaceNested
              : hovered && Platform.OS === 'web' && !disabled
                ? colors.fill
                : 'transparent',
          },
          ring.style,
        ]}>
        {thumb}
        <View style={styles.texts}>
          <Text variant="body" numberOfLines={2}>
            {title}
          </Text>
          <Text variant="footnote" color="secondary" numberOfLines={2}>
            {meta}
          </Text>
        </View>
      </Pressable>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={addLabel}
        accessibilityState={{ disabled: !!disabled }}
        disabled={disabled}
        hitSlop={4}
        onPress={() => {
          haptics.light();
          onAdd();
        }}
        onFocus={addRing.onFocus}
        onBlur={addRing.onBlur}
        style={({ pressed }) => [styles.addHit, { opacity: disabled ? 0.4 : pressed ? 0.6 : 1 }, addRing.style]}>
        <View style={[styles.add, { backgroundColor: inTray ? colors.tint : colors.tintSoft }]}>
          {inTray ? (
            <Text variant="caption" weight="700" color={colors.onTint} numberOfLines={1} adjustsFontSizeToFit>
              {countText}
            </Text>
          ) : (
            <SymbolIcon name="plus" size={16} weight="semibold" color={colors.tintText} />
          )}
        </View>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', paddingRight: spacing.xs },
  main: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    paddingLeft: spacing.lg,
    paddingRight: spacing.sm,
    paddingVertical: spacing.sm + 2,
    minHeight: MIN_TOUCH + 12,
  },
  texts: { flex: 1, gap: 2 },
  addHit: {
    width: MIN_TOUCH + 4,
    height: MIN_TOUCH + 4,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: MIN_TOUCH,
  },
  add: { width: 32, height: 32, borderRadius: 16, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 2 },
});
