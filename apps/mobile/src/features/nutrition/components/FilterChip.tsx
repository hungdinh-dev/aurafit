import { Pressable, Text as RNText, StyleSheet } from 'react-native';

import { LineIcon, Text, haptics, radii, spacing, useTheme } from '@/ui';

import { useFocusRing } from './focusRing';

export type FilterChipProps = {
  /** Already-translated label. */
  label: string;
  /** Highlighted (a filter of this chip is on). */
  selected?: boolean;
  /** Opens a picker / sheet: draws a chevron after the label. */
  menu?: boolean;
  /** Leading emoji (a picked food group). */
  emoji?: string;
  onPress: () => void;
  accessibilityLabel?: string;
  accessibilityHint?: string;
};

/**
 * Pill of the filter row under the "Thêm món" tabs – the kit's `Chip` look, plus an optional
 * leading emoji and a trailing chevron for chips that open a sheet ("Dinh dưỡng ▾", "Nhóm món ▾").
 */
export function FilterChip({ label, selected = false, menu = false, emoji, onPress, accessibilityLabel, accessibilityHint }: FilterChipProps) {
  const { colors } = useTheme();
  const ring = useFocusRing(colors.tint, 2);
  const fg = selected ? colors.tintText : colors.label;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel ?? label}
      accessibilityHint={accessibilityHint}
      accessibilityState={{ selected }}
      hitSlop={6}
      onPress={() => {
        haptics.selection();
        onPress();
      }}
      onFocus={ring.onFocus}
      onBlur={ring.onBlur}
      style={({ pressed }) => [
        styles.chip,
        {
          backgroundColor: selected ? colors.tintSoft : colors.fill,
          borderColor: selected ? colors.tint : 'transparent',
          opacity: pressed ? 0.7 : 1,
        },
        ring.style,
      ]}>
      {emoji ? (
        // Plain RN Text: emoji must not take the app's text color or font weight.
        <RNText style={styles.emoji} allowFontScaling={false} accessibilityElementsHidden importantForAccessibility="no">
          {emoji}
        </RNText>
      ) : null}
      <Text variant="subheadline" weight="500" color={fg} numberOfLines={1}>
        {label}
      </Text>
      {menu ? <LineIcon name="chevron.down" size={16} color={fg} strokeWidth={2.2} /> : null}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  chip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs + 2,
    minHeight: 34,
    paddingHorizontal: spacing.md + 2,
    borderRadius: radii.pill,
    borderWidth: 1,
  },
  emoji: { fontSize: 15, lineHeight: 20 },
});
